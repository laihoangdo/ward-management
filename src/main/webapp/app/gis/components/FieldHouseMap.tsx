import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// Registers the MapLibre worker URL before any map instance is created.
import '../utils/maplibreWorkerUrl';
import { HouseholdFacility, HouseholdStatus } from '../types';
import { baDiemCommuneBoundary as boundary, baDiemCommuneBounds } from '../data/baDiemCommuneBoundary';
import {
  FieldHouse,
  houseBounds,
  indexHouseholds,
  mergeSavedHouse,
  moveHouse,
  persistedHouse,
  validateDraft,
  validateBuildingProperties,
  DEFAULT_FLOOR_HEIGHT,
  MAX_BUILDING_FLOORS,
  MAX_BUILDING_HEIGHT,
} from '../utils/fieldHouseGeometry';
import { containsHousePoint } from '../utils/houseFootprints';
import { localRasterRequest } from '../utils/localRasterRequest';
import { prepareVectorBasemap, VECTOR_BASEMAP_STYLE_URL } from '../utils/vectorBasemap';
import './FieldHouseMap.css';
import { frameMapCapture, MapCaptureOfficer } from '../utils/mapCapture';
import { MapCapturePreview } from './MapCapturePreview';
import FieldHousePropertiesEditor from './FieldHousePropertiesEditor';
import ConfirmFloorsControl from './ConfirmFloorsControl';
import HeightSourceBadge from './HeightSourceBadge';
import BuildingPhotoStrip from './BuildingPhotoStrip';
import { buildingPhotoService, FacadePhotoRef } from '../services/buildingPhotoService';
import { parseCoordinateQuery } from '../utils/householdSearch';
import { createHamletHouseLoader, hamletFileUrl, HamletHouseLoader, HamletIndex } from '../utils/hamletHouseLoader';
import {
  BUILDING_THEMES,
  BuildingTheme,
  CATEGORY_SCALE,
  categoryBucket,
  HEIGHT_SOURCE_SCALE,
  heightSourceColor,
  HouseholdCategory,
  OCCUPANCY_SCALE,
  RECENCY_SCALE,
  RESIDENT_SCALE,
  recencyBucket,
  residentBucket,
  themeColor,
} from '../utils/buildingTheme';
import { areaSummary } from '../utils/areaSummary';
import { drawLabelImage, LABEL_IMAGE_PREFIX, LABEL_PIXEL_RATIO, LANDMARK_IMAGE_PREFIX, labelText } from '../utils/mapLabelImage';
import { useFieldNavigation } from '../navigation/useFieldNavigation';
import { NavigationCard } from '../navigation/NavigationCard';
import { searchPlaces } from '../navigation/placeSearch';
import { loadRoads } from '../navigation/roadData';
import { ROAD_SURFACE_COLOR, roadSurface } from '../utils/roadSurface';
import { ActionMenu, ActionMenuItem, ResponsiveDialog } from '../../shared/ui';
import {
  EMPTY,
  HAMLET_LOAD_FAILED,
  VIEWPORT_LOAD_DELAY_MS,
  HAMLET_VIEWPORT_MIN_ZOOM,
  ZOOM_IN_TO_LOAD,
  THREE_REBUILD_DELAY_MS,
  mergeHamletHouses,
  mergeSavedHouses,
  useAfterCommit,
  HEIGHT_ATTRIBUTION,
  STATUS,
  COLORS,
  STATUS_PRIORITY,
  highestStatus,
  QUICK_RESULT_LIMIT,
  MAX_AREA_HIGHLIGHTS,
  MAX_AREA_ROWS,
  MAX_LANDMARKS,
  DIM_COLOR,
  THEME_EXPRESSION,
  searchHouseholds,
  MAX_DIFF_FEATURES,
  MAX_LABEL_IMAGES,
  boundsOfPoints,
  COMPACT_TOOLBAR_QUERY,
  PHONE_SHEET_QUERY,
  PHONE_TOOLBAR_QUERY,
  COMPACT_MAP_QUERY,
  useMediaQuery,
  type FieldEffects,
  territoryPolygons,
  centerOf,
  enrichHouseForThree,
  insidePoint,
} from './fieldHouseMapSupport';

/** Order of the phone "…" menu: view first, then editing, capture and display. */
const PHONE_TOOL_ORDER = [
  'reset-view',
  'overview',
  'street',
  'rotate-left',
  'rotate-right',
  'draw',
  'area',
  'capture',
  'three',
  'fullscreen',
  'guide',
];

/** The unmatched-household list renders at most this many rows; the filter reaches the rest. */
const TEMPORARY_LIST_LIMIT = 50;

interface Props {
  captureOfficer?: MapCaptureOfficer;
  households: HouseholdFacility[];
  canAdd: boolean;
  canLink: boolean;
  onAdd: (coordinates: [number, number]) => void;
  onSelect: (household: HouseholdFacility) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  /** Commune-level users open on the whole commune from above; others open on their assigned hamlets. */
  communeOverview?: boolean;
  /** Officer location and routing to a building (the 3D field map only). */
  navigation?: boolean;
  /** Route asked from outside the map (household record): the household to go to; a new nonce starts a new route. */
  routeTarget?: { householdId: string; nonce: number } | null;
}
/** Longest wait for the road lines before the first Three.js build (they turn walls into road-facing facades). */
const ROADS_WAIT_MS = 1500;

export default function FieldHouseMap({
  households,
  canAdd,
  canLink,
  onAdd,
  onSelect,
  isFullscreen,
  onToggleFullscreen,
  captureOfficer,
  communeOverview = false,
  navigation = false,
  routeTarget = null,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const initializedMapRef = useRef<maplibregl.Map | null>(null);
  const framedMapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const nav = useFieldNavigation(mapRef, ready && navigation);
  const compactToolbar = useMediaQuery(COMPACT_TOOLBAR_QUERY);
  const phoneSheet = useMediaQuery(PHONE_SHEET_QUERY);
  // Phones (< 768 px): one toolbar row, the search field behind "Tìm", the temporary-point line folded into a chip.
  const phoneToolbar = useMediaQuery(PHONE_TOOLBAR_QUERY);
  const [phoneSearchOpen, setPhoneSearchOpen] = useState(false);
  const [temporaryListOpen, setTemporaryListOpen] = useState(false);
  const [temporaryFilter, setTemporaryFilter] = useState('');
  const quickSearchBoxRef = useRef<HTMLDivElement>(null);
  const quickSearchInputRef = useRef<HTMLInputElement>(null);
  const phoneSearchButtonRef = useRef<HTMLButtonElement>(null);
  const showQuickSearch = !phoneToolbar || phoneSearchOpen;
  useEffect(() => {
    if (phoneToolbar && phoneSearchOpen) quickSearchInputRef.current?.focus();
  }, [phoneToolbar, phoneSearchOpen]);
  /** Folds the phone search field away; focus inside it goes back to "Tìm" so keyboard users are not dropped. */
  const closePhoneSearch = () => {
    if (!phoneToolbar || !phoneSearchOpen) return;
    const hadFocus = Boolean(quickSearchBoxRef.current?.contains(document.activeElement));
    setPhoneSearchOpen(false);
    if (hadFocus) phoneSearchButtonRef.current?.focus();
  };
  const [is3DPitch, setIs3DPitch] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(() => !window.matchMedia?.(COMPACT_MAP_QUERY)?.matches);
  useEffect(() => {
    const mql = window.matchMedia?.(COMPACT_MAP_QUERY);
    if (!mql?.addEventListener) return undefined;
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setLayersOpen(false);
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  const [loading, setLoading] = useState(true);
  const [screenshotBlob, setScreenshotBlob] = useState<Blob | null>(null);
  const [access, setAccess] = useState<{ global: boolean; territories: unknown[]; hamletIds?: number[] }>({
    global: false,
    territories: [],
  });
  const [hamletBoundaries, setHamletBoundaries] = useState<GeoJSON.FeatureCollection>(EMPTY);
  const territoryShapes = useMemo(() => access.territories.flatMap(territoryPolygons), [access.territories]);
  const realHamlets = useMemo(
    () => hamletBoundaries.features.filter(f => f.properties?.hamletId != null && f.properties?.name),
    [hamletBoundaries],
  );
  const [scopeHamletId, setScopeHamletId] = useState<string>('');
  const [quickSearch, setQuickSearch] = useState<string>('');
  const defaultHamletFeature = useMemo(() => {
    if (!realHamlets.length) return undefined;
    const areaHint = (captureOfficer?.area ?? '').toLocaleLowerCase();
    if (areaHint) {
      const matched = realHamlets.find(f => areaHint.includes(String(f.properties?.name ?? '').toLocaleLowerCase()));
      if (matched) return matched;
    }
    return (
      realHamlets.find(f =>
        String(f.properties?.name ?? '')
          .toLocaleLowerCase()
          .includes('trung chánh'),
      ) ??
      realHamlets.find(f => String(f.properties?.name ?? '').includes('62')) ??
      realHamlets[0]
    );
  }, [realHamlets, captureOfficer?.area]);
  const effectiveScopeHamletId = scopeHamletId || (defaultHamletFeature ? String(defaultHamletFeature.properties?.hamletId) : '');
  const activeTerritoryShapes = useMemo(() => {
    if (!access.global || territoryShapes.length > 0) return territoryShapes;
    if (!realHamlets.length || effectiveScopeHamletId === 'ALL') return [];
    const target = realHamlets.find(f => String(f.properties?.hamletId) === effectiveScopeHamletId) ?? defaultHamletFeature;
    return target ? territoryPolygons(target.geometry) : [];
  }, [access.global, territoryShapes, realHamlets, effectiveScopeHamletId, defaultHamletFeature]);
  const activeTerritoryWithBounds = useMemo(
    () =>
      activeTerritoryShapes.map(geometry => {
        const pts = geometry.coordinates.flat(geometry.type === 'Polygon' ? 1 : 2) as number[][];
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        for (const [x, y] of pts) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
        return { geometry, minX, minY, maxX, maxY };
      }),
    [activeTerritoryShapes],
  );
  const hasThreeScopeRestriction = !access.global || activeTerritoryWithBounds.length > 0;
  const [checkedAccess, setCheckedAccess] = useState({ id: '', allowed: false });
  const [houses, setHouses] = useState<FieldHouse[]>([]);
  const inThreeScopeIds = useMemo(() => {
    if (!hasThreeScopeRestriction) {
      return new Set(houses.filter(h => h.properties.canManage !== false).map(h => h.properties.buildingId));
    }
    if (!activeTerritoryWithBounds.length) return new Set<string>();
    const ids = new Set<string>();
    for (const h of houses) {
      if (h.properties.canManage === false) continue;
      const [lng, lat] = centerOf(h);
      const ring = h.geometry.type === 'Polygon' ? h.geometry.coordinates[0] : h.geometry.coordinates[0]?.[0];
      const sample: [number, number] =
        ring && ring.length >= 3 ? [(ring[0][0] + ring[1][0] + ring[2][0]) / 3, (ring[0][1] + ring[1][1] + ring[2][1]) / 3] : [lng, lat];
      if (
        activeTerritoryWithBounds.some(
          b =>
            (lng >= b.minX && lng <= b.maxX && lat >= b.minY && lat <= b.maxY && containsHousePoint(b.geometry, [lng, lat])) ||
            (sample[0] >= b.minX &&
              sample[0] <= b.maxX &&
              sample[1] >= b.minY &&
              sample[1] <= b.maxY &&
              containsHousePoint(b.geometry, sample)),
        )
      ) {
        ids.add(h.properties.buildingId);
      }
    }
    return ids;
  }, [houses, hasThreeScopeRestriction, activeTerritoryWithBounds]);
  const threeHouses = useMemo(
    () => houses.filter(h => inThreeScopeIds.has(h.properties.buildingId)).map(enrichHouseForThree),
    [houses, inThreeScopeIds],
  );
  const [threeEnabled, setThreeEnabled] = useState(true);
  const [threeActive, setThreeActive] = useState(false);
  // Road lines for road-facing facades; effects build without them and rebuild once when they arrive.
  const [facadeRoads, setFacadeRoads] = useState<Awaited<ReturnType<typeof loadRoads>> | null>(null);
  // The first build waits up to ROADS_WAIT_MS for the roads, so a phone does not build the whole layer twice.
  const [roadsWaitOver, setRoadsWaitOver] = useState(false);
  const effectsRef = useRef<FieldEffects | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [vectorStreetIds, setVectorStreetIds] = useState<string[]>([]);
  const vectorStreetRequestRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [autoLinkError, setAutoLinkError] = useState(false);
  const [autoLinkRetry, setAutoLinkRetry] = useState(0);
  const autoLinkRunningRef = useRef(false);
  const autoLinkAttemptsRef = useRef(new Set<string>());
  // Buildings known to have a database record (loaded, saved or auto-linked); photos can only be added to those.
  const savedBuildingIdsRef = useRef(new Set<string>());
  const [selectedId, setSelectedId] = useState('');
  const [mode, setMode] = useState<'select' | 'draw' | 'move' | 'area'>('select');
  const [draft, setDraft] = useState<number[][]>([]);
  const [height, setHeight] = useState(7);
  const [floors, setFloors] = useState(2);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#b6c9d6');
  const [moveLat, setMoveLat] = useState('');
  const [moveLng, setMoveLng] = useState('');
  const [search, setSearch] = useState('');
  const [linkId, setLinkId] = useState('');
  // Household whose removal from the selected building awaits a second click (inline confirmation).
  const [unlinkId, setUnlinkId] = useState('');
  useEffect(() => setUnlinkId(''), [selectedId]);
  const [status, setStatus] = useState<'all' | HouseholdStatus>('all');
  const [representation, setRepresentation] = useState<'3d' | 'point'>('3d');
  const [theme, setTheme] = useState<BuildingTheme>('status');
  const [themeNow] = useState(() => Date.now());
  // Household categories (subject / party member / retired cadre or veteran) for the "Diện quản lý" colours; loaded when chosen.
  const [categories, setCategories] = useState<{ map: Map<string, HouseholdCategory[]>; subjectsVisible: boolean } | null>(null);
  const noCategories = useMemo(() => new Map<string, HouseholdCategory[]>(), []);
  const categoryMap = categories?.map ?? noCategories;
  useEffect(() => {
    if (theme !== 'category') return undefined;
    let cancelled = false;
    axios
      .get<{ households: Record<string, HouseholdCategory[]>; subjectsVisible: boolean }>('/api/gis/household-categories')
      .then(({ data }) => {
        if (!cancelled) setCategories({ map: new Map(Object.entries(data.households ?? {})), subjectsVisible: data.subjectsVisible });
      })
      .catch(() => {
        if (!cancelled) setNotice('Không tải được diện quản lý của hộ; bản đồ tô màu tạm theo hộ không thuộc diện.');
      });
    return () => {
      cancelled = true;
    };
  }, [theme, households]);
  const [layers, setLayers] = useState({
    satellite: true,
    map: false,
    darkStreets: false,
    buildings: true,
    empty: true,
    occupied: true,
    households: true,
    temporaryHouseholds: true,
    boundary: true,
    hamlets: true,
    roads: true,
  });
  const explicitlyLinked = useMemo(() => new Set(houses.flatMap(h => h.properties.householdIds ?? [])), [houses]);
  const temporaryHouseholds = useMemo(
    () =>
      households.filter(h => {
        if (h.coordinateMethod !== 'RANDOM_WITHIN_TC2' || explicitlyLinked.has(h.id)) return false;
        const [lat, lng] = h.coordinates ?? [];
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || lat === 0 || lng === 0)
          return false;
        return access.global || territoryShapes.some(geometry => containsHousePoint(geometry, [lng, lat]));
      }),
    [households, explicitlyLinked, access.global, territoryShapes],
  );
  const householdsOnMap = useMemo(
    () =>
      access.global
        ? households
        : households.filter(
            h =>
              explicitlyLinked.has(h.id) ||
              (!h.coordinatesEstimated &&
                h.coordinateMethod !== 'RANDOM_WITHIN_TC2' &&
                h.coordinates?.every(Number.isFinite) &&
                territoryShapes.some(geometry => containsHousePoint(geometry, [h.coordinates[1], h.coordinates[0]]))),
          ),
    [access.global, households, explicitlyLinked, territoryShapes],
  );
  const indexed = useMemo(() => indexHouseholds(houses, householdsOnMap), [houses, householdsOnMap]);
  const houseById = useMemo(() => new Map(houses.map(h => [h.properties.buildingId, h])), [houses]);
  const buildingByHouseholdId = useMemo(() => {
    const map = new Map<string, string>();
    for (const [bId, list] of indexed.entries()) {
      for (const h of list) map.set(h.id, bId);
    }
    return map;
  }, [indexed]);
  // Deferred so typing stays responsive while thousands of households are matched.
  const deferredQuickSearch = useDeferredValue(quickSearch);
  const quickMatches = useMemo(
    () => (deferredQuickSearch.trim() ? searchHouseholds(householdsOnMap, deferredQuickSearch, QUICK_RESULT_LIMIT) : []),
    [householdsOnMap, deferredQuickSearch],
  );
  const quickCoordinate = useMemo(() => parseCoordinateQuery(deferredQuickSearch), [deferredQuickSearch]);
  const coordinateMarkerRef = useRef<maplibregl.Marker | null>(null);
  useEffect(
    () => () => {
      coordinateMarkerRef.current?.remove();
    },
    [],
  );
  const [quickActive, setQuickActive] = useState(0);
  useEffect(() => setQuickActive(0), [quickMatches]);
  const selected = houseById.get(selectedId);
  const linked = indexed.get(selectedId) ?? [];
  const savedLinked = linked.filter(h => selected?.properties.householdIds?.includes(h.id));
  const pendingLinked = linked.filter(h => !selected?.properties.householdIds?.includes(h.id));
  const canManageSelected =
    access.global || (selected?.properties.canManage !== false && checkedAccess.id === selectedId && checkedAccess.allowed);
  // Officers recognise a building by its address, not its footprint id; households are only named to users who may manage it.
  const firstLinked = canManageSelected ? savedLinked[0] : undefined;
  // A masked building arrives without its foreign links, so its title comes from the reason it was masked.
  const selectedTitle =
    selected?.properties.accessReason === 'linked-household-outside-scope'
      ? 'Khối nhà có hộ liên kết'
      : selected?.properties.accessReason === 'outside-territory'
        ? 'Khối nhà ngoài phạm vi quản lý'
        : (firstLinked && `${firstLinked.houseNumber} ${firstLinked.street}`.trim()) ||
          selected?.properties.name ||
          (selected?.properties.householdIds?.length ? 'Khối nhà có hộ liên kết' : 'Khối nhà chưa liên kết hộ');
  // An officer-entered height (editor, not marked estimated) is verified even though the editor saves no height source.
  const selectedHeightSource = selected?.properties.heightSource ?? (selected?.properties.estimated === false ? 'manual' : undefined);
  const selectedLevels = selected
    ? (selected.properties.levels ??
      selected.properties.floors ??
      Math.max(1, Math.min(MAX_BUILDING_FLOORS, Math.round(selected.properties.height / DEFAULT_FLOOR_HEIGHT))))
    : 0;
  const mayWriteTerritory = access.global || access.territories.length > 0;
  const deferredSearch = useDeferredValue(search);
  const candidates = useMemo(
    () =>
      searchHouseholds(
        households.filter(h => !linked.some(l => l.id === h.id) && !explicitlyLinked.has(h.id)),
        deferredSearch,
        50,
      ),
    [households, linked, deferredSearch, explicitlyLinked],
  );
  const liveRef = useRef({ mode, canLink, houseById, households, onSelect, busy, indexed, selectedId, pickingOrigin: nav.pickingOrigin });
  liveRef.current = { mode, canLink, houseById, households, onSelect, busy, indexed, selectedId, pickingOrigin: nav.pickingOrigin };
  const tooltipRef = useRef<HTMLDivElement>(null);
  const hoveredIdRef = useRef('');
  const highlightId = (buildingId: string) => {
    const target = liveRef.current.houseById.get(buildingId);
    return target ? String(target.id ?? target.properties.buildingId) : '';
  };
  /** Selection and hover reach the Three.js layer as two texels, not as a 79k-entry state list. */
  const areaIdsRef = useRef<string[]>([]);
  const pushHighlights = () => {
    const selectedKey = highlightId(liveRef.current.selectedId);
    const hoveredKey = highlightId(hoveredIdRef.current);
    effectsRef.current?.setHighlights?.([
      ...areaIdsRef.current.map(highlightId).flatMap(id => (id && id !== selectedKey && id !== hoveredKey ? [{ id, level: 0.5 }] : [])),
      ...(hoveredKey && hoveredKey !== selectedKey ? [{ id: hoveredKey, level: 0.5 }] : []),
      ...(selectedKey ? [{ id: selectedKey, level: 1 }] : []),
    ]);
  };
  const pushHighlightsRef = useRef(pushHighlights);
  pushHighlightsRef.current = pushHighlights;
  // The search result under the pointer or the arrow keys lights up its building, so the list and the map read as one.
  const quickActiveBuildingId = (quickMatches[quickActive] && buildingByHouseholdId.get(quickMatches[quickActive].id)) || '';
  useEffect(() => {
    if (hoveredIdRef.current === quickActiveBuildingId) return;
    hoveredIdRef.current = quickActiveBuildingId;
    pushHighlightsRef.current();
  }, [quickActiveBuildingId]);
  // Area statistics: the polygon being drawn in 'area' mode is summarised as soon as it has three vertices.
  const area = useMemo(() => {
    if (mode !== 'area' || draft.length < 3) return null;
    const loose = [...householdsOnMap.filter(h => !buildingByHouseholdId.has(h.id)), ...temporaryHouseholds];
    return areaSummary(draft, houses, indexed, loose);
  }, [mode, draft, houses, indexed, householdsOnMap, buildingByHouseholdId, temporaryHouseholds]);
  useEffect(() => {
    areaIdsRef.current = area ? area.buildingIds.slice(0, MAX_AREA_HIGHLIGHTS) : [];
    pushHighlightsRef.current();
  }, [area]);
  useEffect(() => {
    if (mode !== 'area') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMode('select');
      setDraft([]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode]);
  const featureCacheRef = useRef(new Map<string, { house: FieldHouse; key: string }>());
  const housesLoadedMapRef = useRef<maplibregl.Map | null>(null);
  const pointsLoadedMapRef = useRef<maplibregl.Map | null>(null);
  const labelImageCountRef = useRef(0);
  /** Fetches building footprints hamlet by hamlet (own hamlets, viewport, or on demand for search and jumps). */
  const loaderRef = useRef<HamletHouseLoader | null>(null);
  const zoomHintShownRef = useRef(false);
  const afterCommit = useAfterCommit();

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        type Collection = GeoJSON.FeatureCollection<FieldHouse['geometry'], FieldHouse['properties']>;
        // Saved records and hamlet outlines must not hold back the viewer's own hamlets: those start as soon as the index
        // and access arrive. Saved records and hamlets merge in either order (mergeSavedHouses / mergeHamletHouses).
        const savedRequest = axios.get<Collection>('/api/gis/field-buildings', { signal: controller.signal });
        const boundariesRequest = axios.get<GeoJSON.FeatureCollection>('/api/gis/field-buildings/boundaries', {
          signal: controller.signal,
        });
        // Their failure is reported below, after the index and access settle.
        void savedRequest.catch(() => undefined);
        void boundariesRequest.catch(() => undefined);
        const [index, territory] = await Promise.all([
          axios.get<HamletIndex>('/content/data/houses/index.json', { signal: controller.signal }),
          axios.get<{ global: boolean; territories: unknown[]; hamletIds?: number[] }>('/api/gis/field-buildings/access', {
            signal: controller.signal,
          }),
        ]);
        const loader = createHamletHouseLoader({
          index: index.data,
          signal: controller.signal,
          fetchHamlet: async (entry, signal) => (await axios.get<Collection>(hamletFileUrl(entry), { signal })).data.features,
          onHouses: arriving => setHouses(previous => mergeHamletHouses(previous, arriving)),
        });
        loaderRef.current = loader;
        // A hamlet-level viewer sees their own hamlets before the loading notice ends; everyone else loads by viewport.
        const own = territory.data.hamletIds ?? [];
        const ownLoads = Promise.allSettled(own.map(id => loader.loadHamlet(id)));
        const [saved, hamlets] = await Promise.all([savedRequest, boundariesRequest]);
        saved.data.features.forEach(h => savedBuildingIdsRef.current.add(h.properties.buildingId));
        setHouses(previous => mergeSavedHouses(previous, saved.data.features));
        setAccess(territory.data);
        setHamletBoundaries(hamlets.data);
        const results = await ownLoads;
        if (controller.signal.aborted) return;
        if (results.some(result => result.status === 'rejected')) setNotice(HAMLET_LOAD_FAILED);
        setLoading(false);
      } catch {
        if (!controller.signal.aborted) {
          setError('Không tải được dữ liệu công trình đã lưu. Kiểm tra kết nối và quyền xem bản đồ, sau đó tải lại trang.');
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      controller.abort();
      loaderRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return undefined;
    let timer = 0;
    const onMoveEnd = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const loader = loaderRef.current;
        if (!loader || mapRef.current !== map) return;
        if (map.getZoom() < HAMLET_VIEWPORT_MIN_ZOOM) {
          if (!loader.loaded().size && !zoomHintShownRef.current) {
            zoomHintShownRef.current = true;
            setNotice(ZOOM_IN_TO_LOAD);
          }
          return;
        }
        const bounds = map.getBounds();
        const center = map.getCenter();
        void loader
          .loadViewport([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()], [center.lng, center.lat])
          .then(() => {
            if (loaderRef.current !== loader) return;
            if (loader.failed().size) setNotice(HAMLET_LOAD_FAILED);
            else setNotice(current => (current === ZOOM_IN_TO_LOAD ? '' : current));
          });
      }, VIEWPORT_LOAD_DELAY_MS);
    };
    map.on('moveend', onMoveEnd);
    return () => {
      window.clearTimeout(timer);
      map.off('moveend', onMoveEnd);
    };
  }, [ready]);

  useEffect(() => {
    if (!selected || access.global) return;
    const controller = new AbortController();
    void axios
      .post<{ allowed: boolean }>('/api/gis/field-buildings/access/check', selected.geometry, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setCheckedAccess({ id: selectedId, allowed: data.allowed });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCheckedAccess({ id: selectedId, allowed: false });
      });
    return () => controller.abort();
  }, [selected, selectedId, access.global]);

  useEffect(() => {
    if (loading || !canLink || !mayWriteTerritory || busy || autoLinkRunningRef.current) return;
    const candidatesToSave: FieldHouse[] = [];
    let hasPendingMatches = false;
    for (const [id, matches] of indexed) {
      const pending = matches
        .filter(h => !explicitlyLinked.has(h.id))
        .map(h => h.id)
        .sort();
      if (!pending.length) continue;
      hasPendingMatches = true;
      const key = `${id}:${pending.join(',')}`;
      if (autoLinkAttemptsRef.current.has(key)) continue;
      autoLinkAttemptsRef.current.add(key);
      const house = houseById.get(id)!;
      if (house.properties.canManage === false) continue;
      candidatesToSave.push({ ...house, properties: { ...house.properties, householdIds: pending } });
    }
    if (!candidatesToSave.length) {
      if (!hasPendingMatches) setAutoLinkError(false);
      return;
    }
    autoLinkRunningRef.current = true;
    setBusy(true);
    setAutoLinkError(false);
    const sync = async () => {
      try {
        for (let offset = 0; offset < candidatesToSave.length; offset += 50) {
          const { data } = await axios.post<GeoJSON.FeatureCollection<FieldHouse['geometry'], FieldHouse['properties']>>(
            '/api/gis/field-buildings/auto-link',
            candidatesToSave.slice(offset, offset + 50).map(persistedHouse),
          );
          const confirmed = new Map(data.features.map(h => [h.properties.buildingId, h]));
          confirmed.forEach((_h, id) => savedBuildingIdsRef.current.add(id));
          setHouses(previous =>
            previous.map(h => {
              const saved = confirmed.get(h.properties.buildingId);
              return saved ? mergeSavedHouse(h, saved) : h;
            }),
          );
        }
      } catch {
        setAutoLinkError(true);
      } finally {
        autoLinkRunningRef.current = false;
        setBusy(false);
      }
    };
    void sync();
  }, [loading, canLink, mayWriteTerritory, busy, indexed, explicitlyLinked, houseById, autoLinkRetry]);

  useEffect(() => {
    setReady(false);
    initializedMapRef.current = null;
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const map = new maplibregl.Map({
      container: containerRef.current!,
      center: [106.56, 10.84],
      zoom: 16,
      pitch: 55,
      minPitch: 0,
      maxPitch: 75,
      maxZoom: 21,
      bearingSnap: 0,
      dragRotate: true,
      pitchWithRotate: true,
      dragPan: { linearity: 0.25, deceleration: 2200, maxSpeed: 1200 },
      scrollZoom: true,
      touchZoomRotate: true,
      touchPitch: true,
      // Cap render resolution on touch devices with high-DPI screens: building
      // geometry stays intact, while the GPU renders fewer pixels per gesture.
      ...(coarsePointer ? { pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5) } : {}),
      clickTolerance: coarsePointer ? 8 : 5,
      transformRequest: localRasterRequest,
      canvasContextAttributes: { preserveDrawingBuffer: true },
      style: {
        version: 8,
        sources: {
          // Surrounding imagery stops at z15; capping the source lets MapLibre enlarge it where no z16-18 tile exists.
          'satellite-context': {
            type: 'raster',
            tiles: [`${location.origin}/content/assets/badiem_satellite/{z}/{x}/{y}.jpg`],
            tileSize: 256,
            minzoom: 5,
            maxzoom: 15,
            bounds: [106.4, 10.72, 106.75, 10.98],
            attribution: 'Ảnh vệ tinh hiện có của dự án',
          },
          satellite: {
            type: 'raster',
            tiles: [`${location.origin}/content/assets/badiem_satellite/{z}/{x}/{y}.jpg`],
            tileSize: 256,
            minzoom: 16,
            maxzoom: 18,
            bounds: [106.5, 10.79, 106.63, 10.91],
            attribution: 'Ảnh vệ tinh hiện có của dự án',
          },
          streets: {
            type: 'raster',
            tiles: [`${location.origin}/content/assets/badiem_map/{z}/{x}/{y}.png`],
            tileSize: 256,
            minzoom: 1,
            maxzoom: 18,
            bounds: [106.5, 10.79, 106.63, 10.91],
            attribution: 'Bản đồ nền hiện có của dự án',
          },
        },
        layers: [
          // Earth tone: the area beyond the imagery should recede, not read as a hole in the map.
          { id: 'ground', type: 'background', paint: { 'background-color': '#3a4036' } },
          { id: 'satellite-context', type: 'raster', source: 'satellite-context', paint: { 'raster-fade-duration': 0 } },
          { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-fade-duration': 0 } },
          { id: 'streets', type: 'raster', source: 'streets', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } },
        ],
      },
    });
    mapRef.current = map;
    // MapLibre interpolates wheel input and applies inertia without React updates per frame.
    map.scrollZoom.setWheelZoomRate(1 / 650);
    map.scrollZoom.setZoomRate(1 / 120);
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: false }));
    map.on('load', () => {
      if (mapRef.current !== map) return;
      // promoteId lets a saved building be patched in place instead of reloading all features.
      map.addSource('houses', {
        type: 'geojson',
        data: EMPTY,
        maxzoom: 20,
        promoteId: 'buildingId',
        attribution: HEIGHT_ATTRIBUTION,
      });
      map.addLayer({
        id: 'houses-3d-outside',
        type: 'fill-extrusion',
        source: 'houses',
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-color': ['coalesce', ['get', 'displayColor'], '#b6c9d6'],
          'fill-extrusion-opacity': 0.84,
        },
      });
      // Asphalt surface sits under the lowest building layer; roads arrive lazily and a failed load just leaves it empty.
      map.addSource('road-surface', { type: 'geojson', data: EMPTY });
      map.addLayer(
        { id: 'road-surface', type: 'fill', source: 'road-surface', paint: { 'fill-color': ROAD_SURFACE_COLOR, 'fill-opacity': 1 } },
        'houses-3d-outside',
      );
      loadRoads()
        .then(roads => {
          if (mapRef.current !== map) return;
          (map.getSource('road-surface') as maplibregl.GeoJSONSource | undefined)?.setData(roadSurface(roads));
          setFacadeRoads(roads);
        })
        .catch(() => undefined)
        .finally(() => setRoadsWaitOver(true));
      map.addLayer({
        id: 'houses-3d',
        type: 'fill-extrusion',
        source: 'houses',
        paint: {
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-color': ['case', ['==', ['get', 'buildingId'], ''], '#fbbf24', ['coalesce', ['get', 'displayColor'], '#b6c9d6']],
          'fill-extrusion-opacity': 0.88,
        },
      });
      map.addSource('house-points', { type: 'geojson', data: EMPTY, promoteId: 'buildingId', attribution: HEIGHT_ATTRIBUTION });
      map.addLayer({
        id: 'house-points',
        type: 'circle',
        source: 'house-points',
        paint: {
          'circle-radius': 5,
          'circle-color': ['coalesce', ['get', 'displayColor'], '#b6c9d6'],
          'circle-stroke-width': 1,
          'circle-stroke-color': '#fff',
        },
      });
      const statusCount = (value: HouseholdStatus): maplibregl.ExpressionSpecification => [
        '+',
        ['case', ['==', ['get', 'status'], value], 1, 0],
      ];
      // Far out, unlinked household points merge into one circle per neighbourhood; each cluster keeps a count per status.
      map.addSource('households', {
        type: 'geojson',
        data: EMPTY,
        cluster: true,
        clusterMaxZoom: 15,
        clusterRadius: 44,
        clusterProperties: {
          alert: statusCount('alert'),
          warning: statusCount('warning'),
          business: statusCount('business'),
          normal: statusCount('normal'),
          unverified: statusCount('unverified'),
        },
      });
      map.addLayer({
        id: 'household-clusters',
        type: 'circle',
        source: 'households',
        filter: ['has', 'point_count'],
        paint: {
          'circle-radius': ['step', ['get', 'point_count'], 9, 20, 13, 100, 17, 500, 22],
          'circle-color': [
            'case',
            ['>', ['get', 'alert'], 0],
            COLORS.alert,
            ['>', ['get', 'warning'], 0],
            COLORS.warning,
            ['>', ['get', 'business'], 0],
            COLORS.business,
            ['>', ['get', 'normal'], 0],
            COLORS.normal,
            COLORS.unverified,
          ],
          'circle-opacity': 0.85,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#fff',
        },
      });
      map.addLayer({
        id: 'households',
        type: 'circle',
        source: 'households',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': 5,
          'circle-color': [
            'match',
            ['get', 'status'],
            'alert',
            COLORS.alert,
            'warning',
            COLORS.warning,
            'business',
            COLORS.business,
            'normal',
            COLORS.normal,
            COLORS.unverified,
          ],
          'circle-stroke-width': 1,
          'circle-stroke-color': '#fff',
        },
      });
      map.addSource('temporary-households', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'temporary-households',
        type: 'circle',
        source: 'temporary-households',
        paint: {
          'circle-radius': 5,
          'circle-color': '#f97316',
          'circle-opacity': 0.9,
          'circle-stroke-width': 1,
          'circle-stroke-color': '#fff',
        },
      });
      map.addSource('boundary', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: boundary.features.filter(f => f.properties.kind === 'commune_boundary'),
        } as GeoJSON.FeatureCollection,
      });
      map.addLayer({ id: 'boundary', type: 'line', source: 'boundary', paint: { 'line-color': '#f43f5e', 'line-width': 3 } });
      map.addSource('hamlets', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'hamlet-boundaries',
        type: 'line',
        source: 'hamlets',
        paint: { 'line-color': '#fbbf24', 'line-width': 1.5, 'line-dasharray': [3, 2] },
      });
      map.addSource('assigned-territories', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'assigned-territories',
        type: 'fill',
        source: 'assigned-territories',
        paint: { 'fill-color': '#10b981', 'fill-opacity': 0.08 },
      });
      map.addLayer({
        id: 'assigned-boundaries',
        type: 'line',
        source: 'assigned-territories',
        paint: { 'line-color': '#10b981', 'line-width': 2 },
      });
      // House numbers: images drawn on demand, so no glyph server is needed offline.
      map.addSource('house-labels', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'house-labels',
        type: 'symbol',
        source: 'house-labels',
        minzoom: 17,
        layout: {
          'icon-image': ['concat', LABEL_IMAGE_PREFIX, ['get', 'label']],
          'icon-anchor': 'bottom',
          'icon-offset': [0, -4],
          'icon-padding': 4,
          'symbol-sort-key': ['get', 'rank'],
        },
      });
      // Landmarks: visible from far out, so the user keeps their bearings while rotating the map.
      map.addSource('landmark-labels', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'landmark-labels',
        type: 'symbol',
        source: 'landmark-labels',
        minzoom: 14.5,
        layout: {
          'icon-image': ['concat', LANDMARK_IMAGE_PREFIX, ['get', 'label']],
          'icon-anchor': 'bottom',
          'icon-offset': [0, -6],
          'icon-padding': 6,
          'symbol-sort-key': ['get', 'rank'],
        },
      });
      map.addSource('draft', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'draft-fill',
        type: 'fill',
        source: 'draft',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#fbbf24', 'fill-opacity': 0.35 },
      });
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft',
        filter: ['!=', ['geometry-type'], 'Point'],
        paint: { 'line-color': '#fbbf24', 'line-width': 3 },
      });
      map.addLayer({
        id: 'draft-vertices',
        type: 'circle',
        source: 'draft',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-color': '#fff', 'circle-radius': 5, 'circle-stroke-color': '#fbbf24', 'circle-stroke-width': 2 },
      });
      initializedMapRef.current = map;
      setReady(true);
    });
    map.on('click', event => {
      const live = liveRef.current;
      // While choosing a route start on the map, the click belongs to the navigation picker.
      if (live.busy || live.pickingOrigin) return;
      if ((live.mode === 'draw' && live.canLink) || live.mode === 'area') {
        setDraft(prev => [...prev, [event.lngLat.lng, event.lngLat.lat]]);
        return;
      }
      if (live.mode === 'move' && live.canLink) {
        setMoveLat(event.lngLat.lat.toFixed(7));
        setMoveLng(event.lngLat.lng.toFixed(7));
        return;
      }
      if (!map.getLayer('houses-3d')) return;
      const hits = map.queryRenderedFeatures(event.point, {
        layers: ['temporary-households', 'households', 'household-clusters', 'house-points', 'houses-3d'],
      });
      const h = hits.find(f => f.layer.id === 'temporary-households') ?? hits.find(f => f.layer.id === 'households');
      if (!h && hits.some(f => f.layer.id === 'household-clusters')) {
        map.easeTo({ center: event.lngLat, zoom: Math.min(map.getZoom() + 2, 18), duration: 500 });
        return;
      }
      if (h) {
        const record = live.households.find(item => item.id === h.properties.id);
        if (record) live.onSelect(record);
        return;
      }
      const id = hits.find(f => f.properties.buildingId)?.properties.buildingId;
      if (id && live.houseById.has(id)) {
        if ((containerRef.current?.clientWidth ?? 1000) <= 1024 || window.matchMedia?.(COMPACT_MAP_QUERY).matches) setLayersOpen(false);
        setSelectedId(id);
        setSearch('');
        setLinkId('');
        setNotice('');
        setError('');
      }
    });
    // MapLibre 6 resolves missing images through this callback; the styleimagemissing event fires too late to supply them.
    map.setMissingStyleImageResolver?.((id: string) => {
      if (typeof id !== 'string' || labelImageCountRef.current >= MAX_LABEL_IMAGES) return;
      const landmark = id.startsWith(LANDMARK_IMAGE_PREFIX);
      if (!landmark && !id.startsWith(LABEL_IMAGE_PREFIX)) return;
      const image = drawLabelImage(id.slice((landmark ? LANDMARK_IMAGE_PREFIX : LABEL_IMAGE_PREFIX).length), landmark);
      if (!image || map.hasImage(id)) return;
      map.addImage(id, image, { pixelRatio: LABEL_PIXEL_RATIO });
      labelImageCountRef.current += 1;
    });
    // Hover: one query per animation frame, written straight to the DOM and the GPU (no React render).
    let hoverFrame = 0;
    let hoverEvent: maplibregl.MapMouseEvent | null = null;
    const hideHover = () => {
      if (tooltipRef.current) tooltipRef.current.hidden = true;
      if (hoveredIdRef.current) {
        hoveredIdRef.current = '';
        pushHighlightsRef.current();
      }
    };
    const runHover = () => {
      hoverFrame = 0;
      const event = hoverEvent;
      const live = liveRef.current;
      if (!event || mapRef.current !== map || live.mode !== 'select' || map.isMoving() || !map.getLayer('houses-3d')) {
        hideHover();
        return;
      }
      const hit = map.queryRenderedFeatures(event.point, { layers: ['house-points', 'houses-3d'] })[0];
      const id = String(hit?.properties?.buildingId ?? '');
      const target = id ? live.houseById.get(id) : undefined;
      map.getCanvas().style.cursor = target ? 'pointer' : '';
      const tip = tooltipRef.current;
      if (!target || !tip) {
        hideHover();
        return;
      }
      const residents = live.indexed.get(id) ?? [];
      const first = residents[0];
      tip.textContent = [
        target.properties.name || (first ? `${first.houseNumber} ${first.street}`.trim() : 'Công trình'),
        residents.length ? `${residents.length} hộ · ${first.ownerName}${residents.length > 1 ? '…' : ''}` : 'Chưa có hộ dân',
      ].join(' — ');
      tip.style.transform = `translate(${Math.round(event.point.x + 14)}px, ${Math.round(event.point.y + 14)}px)`;
      tip.hidden = false;
      if (hoveredIdRef.current !== id) {
        hoveredIdRef.current = id;
        pushHighlightsRef.current();
      }
    };
    map.on('mousemove', (event: maplibregl.MapMouseEvent) => {
      hoverEvent = event;
      if (!hoverFrame) hoverFrame = requestAnimationFrame(runHover);
    });
    map.on('mouseout', () => {
      hoverEvent = null;
      hideHover();
    });
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current!);
    return () => {
      observer.disconnect();
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      effectsRef.current?.dispose();
      effectsRef.current = null;
      initializedMapRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  // The offline street tiles cover only part of the map; online streets fill the rest, requested only when the layer is on.
  useEffect(() => {
    const map = mapRef.current;
    if (!(layers.map || layers.darkStreets) || !ready || !map || initializedMapRef.current !== map) return;
    if (vectorStreetIds.length || vectorStreetRequestRef.current) return;
    const request = new AbortController();
    vectorStreetRequestRef.current = request;
    void (async () => {
      try {
        const response = await fetch(VECTOR_BASEMAP_STYLE_URL, { signal: request.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const basemap = prepareVectorBasemap((await response.json()) as maplibregl.StyleSpecification);
        if (mapRef.current !== map) return;
        map.setGlyphs(basemap.glyphs);
        if (typeof basemap.sprite === 'string') map.setSprite(basemap.sprite);
        Object.entries(basemap.sources).forEach(([id, source]) => map.addSource(id, source));
        basemap.layers.forEach(layer => map.addLayer(layer, 'streets'));
        setVectorStreetIds(basemap.layers.map(layer => layer.id));
      } catch {
        if (!request.signal.aborted) setNotice('Không tải được nền đường phố trực tuyến; phần ngoài khu vực có sẵn tạm để trống.');
      } finally {
        vectorStreetRequestRef.current = null;
      }
    })();
  }, [ready, layers.map, layers.darkStreets, vectorStreetIds.length]);
  useEffect(() => () => vectorStreetRequestRef.current?.abort(), []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    map.getCanvas().style.cursor = mode === 'select' ? '' : 'crosshair';
    map.doubleClickZoom[mode === 'draw' || mode === 'area' ? 'disable' : 'enable']();
  }, [mode, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    const decorate = (h: FieldHouse) => {
      const residents = indexed.get(h.properties.buildingId) ?? [];
      return {
        ...h,
        properties: {
          ...h.properties,
          inThreeScope: inThreeScopeIds.has(h.properties.buildingId),
          occupied: residents.length > 0,
          normal: residents.some(r => r.status === 'normal'),
          unverified: residents.some(r => r.status === 'unverified'),
          warning: residents.some(r => r.status === 'warning'),
          alert: residents.some(r => r.status === 'alert'),
          business: residents.some(r => r.status === 'business'),
          residentBucket: residentBucket(residents),
          checkedBucket: recencyBucket(residents, themeNow),
          categoryBucket: categoryBucket(residents, categoryMap),
          displayColor: residents.length ? COLORS[highestStatus(residents)] : (h.properties.color ?? '#b6c9d6'),
        },
      };
    };
    const asPoint = (h: ReturnType<typeof decorate>) => ({ ...h, geometry: { type: 'Point' as const, coordinates: centerOf(h) } });
    // Find which buildings actually changed since the last run (a save touches one or two of 79k).
    const previous = featureCacheRef.current;
    const next = new Map<string, { house: FieldHouse; key: string }>();
    const changed: FieldHouse[] = [];
    for (const h of houses) {
      const id = h.properties.buildingId;
      const residents = indexed.get(id);
      const buckets = `${residentBucket(residents ?? [])}|${recencyBucket(residents ?? [], themeNow)}|${categoryBucket(residents ?? [], categoryMap)}`;
      const key = `${inThreeScopeIds.has(id) ? 1 : 0}|${residents ? residents.map(r => r.status).join(',') : ''}|${buckets}`;
      const cached = previous.get(id);
      if (!cached || cached.house !== h || cached.key !== key) changed.push(h);
      next.set(id, { house: h, key });
    }
    featureCacheRef.current = next;
    const houseSource = map.getSource('houses') as maplibregl.GeoJSONSource | undefined;
    const pointSource = map.getSource('house-points') as maplibregl.GeoJSONSource | undefined;
    // The 79k-point copy is only needed by the Point view; it is built the first time that view is chosen.
    const wantPoints = representation === 'point';
    const pointsLoaded = pointsLoadedMapRef.current === map;
    const canDiff =
      housesLoadedMapRef.current === map &&
      next.size === houses.length &&
      previous.size <= next.size &&
      changed.length <= MAX_DIFF_FEATURES &&
      typeof houseSource?.updateData === 'function' &&
      (!pointsLoaded || typeof pointSource?.updateData === 'function');
    const loadAllPoints = () => {
      pointSource?.setData({ type: 'FeatureCollection', features: houses.map(h => asPoint(decorate(h))) });
      pointsLoadedMapRef.current = houses.length ? map : null;
    };
    if (canDiff) {
      if (changed.length) {
        // Adding a feature whose id already exists replaces it.
        const features = changed.map(decorate);
        houseSource.updateData({ add: features });
        if (pointsLoaded) pointSource?.updateData({ add: features.map(asPoint) });
      }
      if (wantPoints && !pointsLoaded) loadAllPoints();
      return;
    }
    houseSource?.setData({ type: 'FeatureCollection', features: houses.map(decorate) });
    housesLoadedMapRef.current = houses.length ? map : null;
    if (wantPoints || pointsLoaded) loadAllPoints();
  }, [houses, indexed, ready, inThreeScopeIds, representation, themeNow, categoryMap]);

  // House-number labels for buildings with households, honouring the status filter.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    const features: GeoJSON.Feature[] = [];
    if (layers.buildings && layers.occupied)
      for (const [id, residents] of indexed) {
        const target = houseById.get(id);
        if (!target || !residents.length || (status !== 'all' && !residents.some(r => r.status === status))) continue;
        const first = residents[0];
        // Without a building name or house number, one owner's name would mislabel a shared building: show the count.
        const place = target.properties.name || first.houseNumber;
        const count = `${residents.length} hộ`;
        // A business or enterprise in the building is named on it, so officers find shops and companies by sight.
        const business = residents.find(r => r.type === 'business' && r.businessName?.trim())?.businessName?.trim();
        const base = residents.length > 1 ? (place ? `${place} · ${count}` : count) : place || (business ? '' : first.ownerName);
        const label = labelText(business ? (base ? `${business} · ${base}` : business) : base);
        if (!label) continue;
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: centerOf(target) },
          // Lower rank wins a collision: alerts first, then the busiest buildings.
          properties: { label, rank: STATUS_PRIORITY.indexOf(highestStatus(residents)) * 1000 - residents.length },
        });
      }
    (map.getSource('house-labels') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
  }, [ready, indexed, houseById, status, layers.buildings, layers.occupied]);

  // Landmark labels: named buildings that hold no household (offices, schools, markets entered by name).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    const named: { house: FieldHouse; label: string; area: number }[] = [];
    if (layers.buildings && layers.empty)
      for (const house of houses) {
        const label = labelText(house.properties.name ?? '');
        if (!label || indexed.has(house.properties.buildingId)) continue;
        const [w, s, e, n] = houseBounds(house);
        named.push({ house, label, area: (e - w) * (n - s) });
      }
    named.sort((a, b) => b.area - a.area);
    (map.getSource('landmark-labels') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: named.slice(0, MAX_LANDMARKS).map(({ house, label }, rank) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: centerOf(house) },
        properties: { label, rank },
      })),
    });
  }, [ready, houses, indexed, layers.buildings, layers.empty]);

  useEffect(() => {
    if (!ready || roadsWaitOver) return undefined;
    const timer = window.setTimeout(() => setRoadsWaitOver(true), ROADS_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [ready, roadsWaitOver]);

  useEffect(() => {
    const map = mapRef.current;
    setThreeActive(false);
    if (!map || !ready || loading || !threeEnabled || representation !== '3d' || !layers.buildings || !roadsWaitOver) return undefined;
    let cancelled = false;
    let effects: FieldEffects | undefined;
    const [west, south, east, north] = baDiemCommuneBounds;
    // Rebuild only for geometry or territory scope changes, never for selection or status filters; hamlets arriving close
    // together within THREE_REBUILD_DELAY_MS share one rebuild.
    const timer = window.setTimeout(() => {
      void import('../three/field-effects.js')
        .then(({ attachFieldEffects }) => {
          if (cancelled) return;
          effects = attachFieldEffects(map, {
            collection: { type: 'FeatureCollection', features: threeHouses },
            anchor: [(west + east) / 2, (south + north) / 2],
            roads: facadeRoads,
            onError() {
              if (!cancelled) {
                setThreeEnabled(false);
                setThreeActive(false);
                setNotice('Hiệu ứng Three.js bị lỗi; đã khôi phục bản đồ gốc.');
              }
            },
          });
          effectsRef.current = effects;
          effects.setDisplayState(displayStatesRef.current);
          effects.setFacadePhotos(facadePhotoListRef.current);
          pushHighlightsRef.current();
          return effects.ready.then(() => {
            if (!cancelled) setThreeActive(true);
          });
        })
        .catch(() => {
          if (!cancelled) {
            setThreeEnabled(false);
            setNotice('Không khởi tạo được hiệu ứng; bản đồ gốc vẫn hoạt động.');
          }
        });
    }, THREE_REBUILD_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      effectsRef.current = null;
      effects?.dispose();
    };
  }, [ready, loading, threeEnabled, threeHouses, representation, layers.buildings, facadeRoads, roadsWaitOver]);

  const displayStates = useMemo(
    () =>
      houses.map((house, index) => {
        const residents = indexed.get(house.properties.buildingId) ?? [];
        const occupied = residents.length > 0;
        const own = house.properties.appearanceSource === 'manual' ? undefined : house.properties.color;
        return {
          id: String(house.id ?? house.properties.buildingId ?? index),
          visible: occupied ? layers.occupied : layers.empty,
          // Filtered-out buildings are dimmed and flattened instead of removed, so the neighbourhood stays readable.
          dim: status !== 'all' && !residents.some(resident => resident.status === status),
          // A data colour tints the roof only; selection is a separate highlight (see pushHighlights).
          tint: occupied,
          // Shared buildings show their households' status mix on the walls (a proportion, not a floor position).
          stack:
            theme === 'status' && residents.length > 1
              ? [...STATUS_PRIORITY, 'unverified' as const].map(key => residents.filter(resident => resident.status === key).length)
              : undefined,
          color:
            theme === 'status'
              ? occupied
                ? COLORS[highestStatus(residents)]
                : own
              : theme === 'heightSource'
                ? heightSourceColor(house.properties.heightSource ?? (house.properties.estimated === false ? 'manual' : undefined))
                : (themeColor(theme, residents, themeNow, categoryMap) ?? own),
        };
      }),
    [houses, indexed, layers.occupied, layers.empty, status, theme, themeNow, categoryMap],
  );
  const themeScale =
    theme === 'status'
      ? (['normal', 'business', 'warning', 'alert', 'unverified'] as HouseholdStatus[]).map(key => ({
          color: COLORS[key],
          label: STATUS[key],
        }))
      : theme === 'residents'
        ? RESIDENT_SCALE
        : theme === 'recency'
          ? RECENCY_SCALE
          : theme === 'category'
            ? CATEGORY_SCALE.filter((item, index) => index !== 0 || categories?.subjectsVisible !== false)
            : theme === 'heightSource'
              ? HEIGHT_SOURCE_SCALE
              : OCCUPANCY_SCALE;
  const themeLegend = [
    ...themeScale,
    { color: '#f97316', label: 'Vị trí tạm' }, // taste-skill-ignore: màu điểm tạm có sẵn của lớp bản đồ
    ...(theme === 'occupancy' || theme === 'heightSource' ? [] : [{ color: '#b6c9d6', label: 'Chưa có hộ' }]),
    ...(status === 'all' ? [] : [{ color: DIM_COLOR, label: 'Không khớp bộ lọc' }]),
  ];
  const displayStatesRef = useRef(displayStates);
  displayStatesRef.current = displayStates;
  useEffect(() => {
    effectsRef.current?.setDisplayState(displayStates);
  }, [displayStates]);
  // Facade photos on the road-facing wall of the Three.js layer; reloaded after any photo change of a building.
  const [facadePhotoRefs, setFacadePhotoRefs] = useState<FacadePhotoRef[]>([]);
  // Bumped for a building whose photos changed, so a re-rectified photo with the same id is fetched again.
  const facadePhotoVersionsRef = useRef(new Map<string, number>());
  const facadePhotoRequestRef = useRef(0);
  const refreshFacadePhotos = useCallback((changedBuildingId?: string) => {
    if (changedBuildingId) facadePhotoVersionsRef.current.set(changedBuildingId, Date.now());
    // Only the newest request may write the list; a slow older answer is dropped.
    const request = ++facadePhotoRequestRef.current;
    buildingPhotoService.facadePhotos().then(
      refs => {
        if (request === facadePhotoRequestRef.current) setFacadePhotoRefs(refs);
      },
      () => undefined,
    );
  }, []);
  useEffect(() => {
    if (ready) refreshFacadePhotos();
  }, [ready, refreshFacadePhotos]);
  // The Three.js copies (enriched heights/roofs), so a fallback photo matches the drawn wall; also limits photos to its scope.
  const threeHouseById = useMemo(() => new Map(threeHouses.map(h => [h.properties.buildingId, h])), [threeHouses]);
  const facadePhotoList = useMemo(
    () =>
      facadePhotoRefs.flatMap(ref => {
        const house = threeHouseById.get(ref.buildingId);
        if (!house) return [];
        const geometry = house.geometry;
        const version = facadePhotoVersionsRef.current.get(ref.buildingId);
        return [
          {
            buildingId: String(house.id ?? house.properties.buildingId),
            url: buildingPhotoService.contentUrl(ref.buildingId, ref.photoId, ref.variant) + (version ? `&v=${version}` : ''),
            variant: ref.variant,
            footprint: geometry.type === 'Polygon' ? geometry.coordinates[0] : geometry.coordinates[0]?.[0],
            height: house.properties.height,
            roofShape: house.properties.roofShape,
          },
        ];
      }),
    [facadePhotoRefs, threeHouseById],
  );
  const facadePhotoListRef = useRef(facadePhotoList);
  facadePhotoListRef.current = facadePhotoList;
  // Photos that failed to load are tried again only with a new list from the server, not on every scope/house change.
  const facadeRefsSentRef = useRef<FacadePhotoRef[] | null>(null);
  useEffect(() => {
    // A layer attached later starts with no failed photos, so the refs count as sent even without one.
    const retryFailed = facadeRefsSentRef.current !== facadePhotoRefs;
    facadeRefsSentRef.current = facadePhotoRefs;
    effectsRef.current?.setFacadePhotos(facadePhotoList, { retryFailed });
  }, [facadePhotoList, facadePhotoRefs]);
  useEffect(() => {
    pushHighlightsRef.current();
  }, [selectedId, houseById]);

  useEffect(() => {
    const map = mapRef.current;
    if (ready && map?.getLayer('houses-3d')) {
      map.setLayoutProperty(
        'houses-3d-outside',
        'visibility',
        threeActive && hasThreeScopeRestriction && layers.buildings && representation === '3d' ? 'visible' : 'none',
      );
      map.setPaintProperty('houses-3d', 'fill-extrusion-opacity', threeActive ? 0 : 0.88);
    }
  }, [ready, threeActive, hasThreeScopeRestriction, layers.buildings, representation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    const colorExpression = [
      'case',
      ['==', ['get', 'buildingId'], selectedId],
      '#fbbf24',
      ...(status === 'all' ? [] : [['!=', ['get', status], true], DIM_COLOR]),
      THEME_EXPRESSION[theme],
    ] as maplibregl.ExpressionSpecification;
    map.setPaintProperty('houses-3d', 'fill-extrusion-color', colorExpression);
    map.setPaintProperty('houses-3d-outside', 'fill-extrusion-color', colorExpression);
    map.setPaintProperty('house-points', 'circle-color', colorExpression);
  }, [selectedId, ready, status, theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    // The status filter only recolours buildings (see the colour expression); the layer switches remove them.
    const filter: maplibregl.FilterSpecification = ['all', ['case', ['get', 'occupied'], layers.occupied, layers.empty]];
    const outsideFilter: maplibregl.FilterSpecification = [
      'all',
      ['==', ['get', 'inThreeScope'], false],
      ['case', ['get', 'occupied'], layers.occupied, layers.empty],
    ];
    map.setFilter('houses-3d-outside', outsideFilter);
    map.setFilter('houses-3d', filter);
    map.setFilter('house-points', filter);
    const show = (id: string, visible: boolean) => map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    // The dark street view replaces every other backdrop so the whole map keeps one style.
    show('satellite-context', layers.satellite && !layers.darkStreets);
    show('satellite', layers.satellite && !layers.darkStreets);
    show('streets', layers.map && !layers.darkStreets);
    vectorStreetIds.forEach(id => show(id, layers.map || layers.darkStreets));
    // Online streets have no land fill of their own; match the light land of the offline street tiles.
    map.setPaintProperty('ground', 'background-color', layers.map && !layers.satellite && !layers.darkStreets ? '#f2efe9' : '#3a4036');
    show('road-surface', layers.roads);
    show('boundary', layers.boundary);
    show('hamlet-boundaries', layers.hamlets);
    show('assigned-territories', layers.hamlets);
    show('assigned-boundaries', layers.hamlets);
    show('houses-3d', layers.buildings && representation === '3d');
    show('house-points', layers.buildings && representation === 'point');
    show('households', layers.households);
    show('household-clusters', layers.households);
    map.setFilter(
      'household-clusters',
      status === 'all' ? ['has', 'point_count'] : ['all', ['has', 'point_count'], ['>', ['get', status], 0]],
    );
    show('temporary-households', layers.temporaryHouseholds);
    map.setFilter('temporary-households', status === 'all' ? null : ['==', ['get', 'status'], status]);
    map.setFilter('households', status === 'all' ? ['!', ['has', 'point_count']] : ['==', ['get', 'status'], status]);
  }, [ready, layers, representation, status, vectorStreetIds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    const displayedTerritories = threeEnabled ? activeTerritoryShapes : territoryShapes;
    (map.getSource('hamlets') as maplibregl.GeoJSONSource | undefined)?.setData(hamletBoundaries);
    (map.getSource('assigned-territories') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: displayedTerritories.map(geometry => ({ type: 'Feature', properties: {}, geometry })),
    });
  }, [ready, hamletBoundaries, activeTerritoryShapes, territoryShapes, threeEnabled]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    (map.getSource('temporary-households') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: temporaryHouseholds.map(h => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [h.coordinates[1], h.coordinates[0]] },
        properties: { id: h.id, status: h.status, coordinateMethod: h.coordinateMethod },
      })),
    });
  }, [ready, temporaryHouseholds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    (map.getSource('households') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: households.flatMap(h => {
        if (explicitlyLinked.has(h.id)) return [];
        const point: number[] | undefined =
          h.coordinates && !h.coordinatesEstimated && h.coordinateMethod !== 'RANDOM_WITHIN_TC2' && h.coordinates.every(Number.isFinite)
            ? [h.coordinates[1], h.coordinates[0]]
            : undefined;
        if (!access.global && point && !territoryShapes.some(geometry => containsHousePoint(geometry, point))) return [];
        return point
          ? [
              {
                type: 'Feature' as const,
                geometry: { type: 'Point' as const, coordinates: point },
                properties: { id: h.id, status: h.status },
              },
            ]
          : [];
      }),
    });
  }, [ready, households, explicitlyLinked, access.global, territoryShapes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || initializedMapRef.current !== map) return;
    const features: GeoJSON.Feature[] = draft.map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: p }, properties: {} }));
    if (draft.length > 1)
      features.push({
        type: 'Feature',
        geometry: draft.length > 2 ? { type: 'Polygon', coordinates: [[...draft, draft[0]]] } : { type: 'LineString', coordinates: draft },
        properties: {},
      });
    if (mode === 'move' && selected && moveLng.trim() && moveLat.trim()) {
      try {
        features.push(moveHouse(selected, Number(moveLng), Number(moveLat)));
      } catch {
        /* Invalid input stays in the form until corrected. */
      }
    }
    (map.getSource('draft') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
  }, [draft, ready, mode, moveLng, moveLat, selected]);

  const persist = async (house: FieldHouse) => {
    if (!access.global) {
      const { data: scope } = await axios.post<{ allowed: boolean }>('/api/gis/field-buildings/access/check', house.geometry);
      if (!scope.allowed) throw Error('Khối nhà nằm ngoài phạm vi ấp được giao hoặc chưa có ranh giới để xác minh.');
    }
    const { data } = await axios.put<FieldHouse>(
      `/api/gis/field-buildings/${encodeURIComponent(house.properties.buildingId)}`,
      persistedHouse(house),
    );
    savedBuildingIdsRef.current.add(data.properties.buildingId);
    setHouses(prev => {
      const index = prev.findIndex(h => h.properties.buildingId === data.properties.buildingId);
      return index < 0 ? [...prev, mergeSavedHouse(house, data)] : prev.map((h, i) => (i === index ? mergeSavedHouse(h, data) : h));
    });
    return data;
  };
  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.status === 409
            ? 'Hộ dân đã liên kết với công trình khác. Vui lòng tải lại dữ liệu.'
            : err.response?.status === 403
              ? 'Bạn chưa được cấp quyền thực hiện thao tác này.'
              : 'Không lưu được dữ liệu. Kiểm tra kết nối, dữ liệu polygon và thử lại.'
          : err instanceof Error
            ? err.message
            : 'Không lưu được dữ liệu. Vui lòng thử lại.',
      );
    } finally {
      setBusy(false);
    }
  };
  const frameCommune = (map: maplibregl.Map) => {
    const b = baDiemCommuneBounds;
    map.fitBounds(
      [
        [b[0], b[1]],
        [b[2], b[3]],
      ],
      { padding: 60, pitch: 0, bearing: 0, duration: 900 },
    );
  };
  const overview = () => {
    const map = mapRef.current;
    if (!map) return;
    frameCommune(map);
  };
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || loading || !map || initializedMapRef.current !== map || framedMapRef.current === map) return;
    framedMapRef.current = map;
    const points = territoryShapes.flatMap(shape => shape.coordinates.flat(shape.type === 'Polygon' ? 1 : 2) as number[][]);
    if (communeOverview || access.global || !points.length) {
      frameCommune(map);
      return;
    }
    const box = boundsOfPoints(points);
    map.fitBounds(
      [
        [box.minX, box.minY],
        [box.maxX, box.maxY],
      ],
      { padding: 48, pitch: 55, bearing: 0, duration: 900 },
    );
  }, [ready, loading, communeOverview, access.global, territoryShapes]);
  const zoomSelected = () => {
    if (selected) {
      const width = containerRef.current?.clientWidth ?? 1000;
      const mapHeight = containerRef.current?.clientHeight ?? 650;
      const compact = width <= 760 || window.matchMedia?.(COMPACT_MAP_QUERY).matches;
      mapRef.current?.fitBounds(houseBounds(selected), {
        padding: compact
          ? { top: Math.min(48, mapHeight * 0.12), bottom: mapHeight * 0.52 + 8, left: 20, right: 20 }
          : { top: 100, bottom: 100, left: 80, right: 360 },
        maxZoom: 20,
        pitch: representation === '3d' ? 55 : 0,
        duration: 800,
      });
    }
  };
  const screenshot = () =>
    void act(async () => {
      const map = mapRef.current;
      if (!map || initializedMapRef.current !== map) throw Error('Bản đồ chưa sẵn sàng để chụp.');
      const pixelRatio = map.getPixelRatio();
      const waitFor = (event: 'idle' | 'render') =>
        new Promise<void>((resolve, reject) => {
          const done = () => {
            clearTimeout(timeout);
            if (mapRef.current !== map) reject(Error('Bản đồ đã đóng. Hãy mở lại và thử chụp.'));
            else resolve();
          };
          const timeout = setTimeout(() => {
            map.off(event, done);
            reject(Error('Bản đồ chưa tải xong. Vui lòng thử chụp lại.'));
          }, 15000);
          map.once(event, done);
          map.triggerRepaint();
        });
      try {
        if (!map.loaded()) await waitFor('idle');
        // Render an actual 2x frame; restore mobile's lower ratio afterwards.
        map.setPixelRatio(2);
        await waitFor('render');
        const center = map.getCenter();
        const canvas = frameMapCapture(map.getCanvas(), captureOfficer, [
          `Trích xuất: ${new Date().toLocaleString('vi-VN')} · Tâm bản đồ: ${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}`,
          `Zoom: ${map.getZoom().toFixed(1)} · ${houses.length.toLocaleString('vi-VN')} công trình · ${layers.darkStreets ? 'OpenFreeMap © OpenMapTiles, dữ liệu OpenStreetMap' : layers.map ? 'Bản đồ nền và ảnh vệ tinh hiện có của dự án' : 'Ảnh vệ tinh hiện có của dự án'} · Chiều cao: Google Open Buildings 2.5D (CC BY 4.0)`,
          ...(layers.temporaryHouseholds && temporaryHouseholds.length
            ? ['Điểm cam: vị trí hộ tạm, chưa xác minh; chưa liên kết công trình.']
            : []),
          ...(layers.hamlets && hamletBoundaries.features.some(feature => feature.properties?.provisional)
            ? ['Ranh giới ấp tạm dựng từ PDF.']
            : []),
        ]);
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(value => (value ? resolve(value) : reject(Error('Không tạo được ảnh PNG.'))), 'image/png'),
        );
        setScreenshotBlob(blob);
      } finally {
        if (mapRef.current === map) map.setPixelRatio(pixelRatio);
      }
    });
  const toggle = (key: keyof typeof layers) => {
    setLayers(prev => ({ ...prev, [key]: !prev[key] }));
  };
  const frameBoundsList = (boundsList: { minX: number; minY: number; maxX: number; maxY: number }[]) => {
    const map = mapRef.current;
    if (!map || !boundsList.length) return;
    const { minX, minY, maxX, maxY } = boundsOfPoints(
      boundsList.flatMap(b => [
        [b.minX, b.minY],
        [b.maxX, b.maxY],
      ]),
    );
    map.fitBounds(
      [
        [minX, minY],
        [maxX, maxY],
      ],
      { padding: 56, maxZoom: 17.8, pitch: 58, bearing: -18, duration: 900 },
    );
  };
  // "lat, lng" search: load the hamlet there, then fly there, drop a pin and select the building that contains the point, if any.
  const showCoordinate = ([lng, lat]: [number, number], loadFailed: boolean) => {
    const map = mapRef.current;
    if (!map) return;
    coordinateMarkerRef.current?.remove();
    coordinateMarkerRef.current = new maplibregl.Marker({ color: '#dc2626' }).setLngLat([lng, lat]).addTo(map);
    const target = houses.find(house => {
      const [w, s, e, n] = houseBounds(house);
      return lng >= w && lng <= e && lat >= s && lat <= n && containsHousePoint(house.geometry, [lng, lat]);
    });
    if (target) {
      setSelectedId(target.properties.buildingId);
      setMode('select');
    }
    map.flyTo({ center: [lng, lat], zoom: 19, pitch: representation === '3d' ? 55 : 0, duration: 800 });
    setNotice(
      target
        ? ''
        : loadFailed
          ? HAMLET_LOAD_FAILED
          : `Không có công trình đã lưu tại ${lat.toFixed(6)}, ${lng.toFixed(6)}; đã cắm ghim vị trí.`,
    );
  };
  // Only the latest search, jump or route may fly or select: a slower hamlet load must not override a newer request
  // or a building the user picked meanwhile.
  const focusRequestRef = useRef(0);
  const beginFocusRequest = () => {
    const token = ++focusRequestRef.current;
    const selectedAtStart = liveRef.current.selectedId;
    return () => focusRequestRef.current === token && liveRef.current.selectedId === selectedAtStart;
  };
  const goToCoordinate = (point: [number, number]) => {
    setQuickSearch('');
    closePhoneSearch();
    if (!mapRef.current) return;
    const current = beginFocusRequest();
    const loader = loaderRef.current;
    if (!loader) {
      showCoordinate(point, false);
      return;
    }
    // The hamlet's buildings reach `houses` on the next render, so the selection runs after that commit.
    const show = (loadFailed: boolean) =>
      afterCommit(() => {
        if (current()) deferredActionsRef.current.showCoordinate(point, loadFailed);
      });
    void loader.loadAt(point).then(
      () => show(false),
      () => show(true),
    );
  };
  const showHousehold = (h: HouseholdFacility) => {
    const bId = buildingByHouseholdId.get(h.id);
    const bHouse = bId ? houseById.get(bId) : undefined;
    if (bId && bHouse) {
      setSelectedId(bId);
      setMode('select');
      const width = containerRef.current?.clientWidth ?? 1000;
      const mapHeight = containerRef.current?.clientHeight ?? 650;
      const compact = width <= 760 || window.matchMedia?.(COMPACT_MAP_QUERY).matches;
      mapRef.current?.fitBounds(houseBounds(bHouse), {
        padding: compact
          ? { top: Math.min(48, mapHeight * 0.12), bottom: mapHeight * 0.52 + 8, left: 20, right: 20 }
          : { top: 100, bottom: 100, left: 80, right: 360 },
        maxZoom: 20,
        pitch: representation === '3d' ? 55 : 0,
        duration: 800,
      });
      return;
    }
    const [lat, lng] = h.coordinates ?? [];
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      mapRef.current?.easeTo({ center: [lng, lat], pitch: 55 });
    }
    onSelect(h);
  };
  // A household matched by coordinates may sit in a hamlet not loaded yet: load it before looking for its building.
  const jumpToHousehold = (h: HouseholdFacility) => {
    setQuickSearch('');
    closePhoneSearch();
    if ((containerRef.current?.clientWidth ?? 1000) <= 1024 || window.matchMedia?.(COMPACT_MAP_QUERY).matches) {
      setLayersOpen(false);
    }
    const current = beginFocusRequest();
    const [lat, lng] = h.coordinates ?? [];
    const loader = loaderRef.current;
    if (!loader || buildingByHouseholdId.has(h.id) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      showHousehold(h);
      return;
    }
    void loader.loadAt([lng, lat]).then(
      () =>
        afterCommit(() => {
          if (current()) deferredActionsRef.current.showHousehold(h);
        }),
      () => {
        if (!current()) return;
        setNotice(HAMLET_LOAD_FAILED);
        showHousehold(h);
      },
    );
  };

  const navigateToHouse = (house: FieldHouse) => {
    const label = house.properties.name || indexed.get(house.properties.buildingId)?.[0]?.ownerName || 'khối nhà đã chọn';
    nav.start({ point: insidePoint(house), label, buildingId: house.properties.buildingId });
    // Small screens: the guidance card replaces the building and layer panels so the road stays visible.
    if ((containerRef.current?.clientWidth ?? 1000) <= 1024 || window.matchMedia?.(COMPACT_MAP_QUERY).matches) {
      setLayersOpen(false);
      setSelectedId('');
    }
  };
  // Route start by text: households with a building or surveyed point, named buildings and road names, all on the device.
  const namedBuildings = useMemo(
    () =>
      houses
        .filter(h => h.properties.name)
        .map(h => ({ id: h.properties.buildingId, name: String(h.properties.name), point: centerOf(h) })),
    [houses],
  );
  const findPlaces = (query: string) =>
    searchPlaces(query, {
      households: householdsOnMap,
      householdPoint(h) {
        const bId = buildingByHouseholdId.get(h.id);
        const house = bId ? houseById.get(bId) : undefined;
        if (house) return centerOf(house);
        const [lat, lng] = h.coordinates ?? [];
        return !h.coordinatesEstimated && h.coordinateMethod !== 'RANDOM_WITHIN_TC2' && Number.isFinite(lat) && Number.isFinite(lng)
          ? [lng as number, lat as number]
          : null;
      },
      buildings: namedBuildings,
      graph: nav.graph,
    });
  // "Chỉ đường" from a household record: its building when linked, otherwise its provisional point.
  const startRoute = (householdId: string) => {
    const household = households.find(h => h.id === householdId);
    const bId = buildingByHouseholdId.get(householdId);
    const house = bId ? houseById.get(bId) : undefined;
    if (house) {
      setSelectedId(house.properties.buildingId);
      navigateToHouse(house);
      return;
    }
    const [lat, lng] = household?.coordinates ?? [];
    if (household && Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      nav.start({
        point: [lng as number, lat as number],
        label: `${household.houseNumber} ${household.street}`.trim() || household.ownerName,
        provisional: true,
      });
    } else {
      setNotice('Hộ chưa có vị trí trên bản đồ nên chưa chỉ đường được.');
    }
  };
  const deferredActionsRef = useRef({ showCoordinate, showHousehold, startRoute });
  deferredActionsRef.current = { showCoordinate, showHousehold, startRoute };
  // Waits for the first load, then loads the household's hamlet so a building matched by coordinates is found.
  const routedNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!navigation || !routeTarget || loading || routedNonceRef.current === routeTarget.nonce) return;
    routedNonceRef.current = routeTarget.nonce;
    const { householdId } = routeTarget;
    const current = beginFocusRequest();
    const [lat, lng] = households.find(h => h.id === householdId)?.coordinates ?? [];
    const loader = loaderRef.current;
    if (!loader || buildingByHouseholdId.has(householdId) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      startRoute(householdId);
      return;
    }
    void loader.loadAt([lng as number, lat as number]).then(
      () =>
        afterCommit(() => {
          if (current()) deferredActionsRef.current.startRoute(householdId);
        }),
      () => {
        if (!current()) return;
        setNotice(HAMLET_LOAD_FAILED);
        startRoute(householdId);
      },
    );
  }, [routeTarget?.nonce, loading]);

  const handleToggleThree = () => {
    const next = !threeEnabled;
    setThreeEnabled(next);
    if (next && activeTerritoryWithBounds.length > 0) {
      frameBoundsList(activeTerritoryWithBounds);
    }
  };
  const handleStartDraw = () => {
    if ((containerRef.current?.clientWidth ?? 1000) <= 1024 || window.matchMedia?.(COMPACT_MAP_QUERY)?.matches) {
      setLayersOpen(false);
    }
    setMode('draw');
    setSelectedId('');
    setDraft([]);
    setError('');
    setNotice('');
    setIs3DPitch(false);
    mapRef.current?.easeTo({ pitch: 0 });
  };
  const handleToggleArea = () => {
    setDraft([]);
    if (mode === 'area') {
      setMode('select');
      return;
    }
    if ((containerRef.current?.clientWidth ?? 1000) <= 1024 || window.matchMedia?.(COMPACT_MAP_QUERY)?.matches) {
      setLayersOpen(false);
    }
    setMode('area');
    setSelectedId('');
    setError('');
    setNotice('');
  };
  const handleStreetLevel = () => {
    const map = mapRef.current;
    if (!map) return;
    setIs3DPitch(true);
    map.easeTo({
      ...(selected ? { center: centerOf(selected) } : {}),
      pitch: 75,
      zoom: Math.max(map.getZoom(), 18.5),
      duration: 600,
    });
  };
  const handleRotate = (step: -45 | 45) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      ...(selected ? { center: centerOf(selected) } : {}),
      bearing: map.getBearing() + step,
      duration: 450,
    });
  };
  const handleResetView = () => {
    setIs3DPitch(true);
    mapRef.current?.easeTo({ bearing: 0, pitch: 55, duration: 600 });
  };
  const handleToggle2D3D = () => {
    const next3D = !is3DPitch;
    setIs3DPitch(next3D);
    mapRef.current?.easeTo(next3D ? { pitch: 55 } : { pitch: 0, bearing: 0 });
  };
  const handleScopeChange = (val: string) => {
    setScopeHamletId(val);
    if (val === 'ALL') {
      setIs3DPitch(false);
      overview();
    } else {
      // The picked hamlet's buildings load even when the map is too far out for viewport loading.
      void loaderRef.current?.loadHamlet(Number(val)).catch(() => setNotice(HAMLET_LOAD_FAILED));
      const target = realHamlets.find(f => String(f.properties?.hamletId) === val);
      if (target) {
        const shapes = territoryPolygons(target.geometry).map(geometry =>
          boundsOfPoints(geometry.coordinates.flat(geometry.type === 'Polygon' ? 1 : 2) as number[][]),
        );
        frameBoundsList(shapes);
      }
    }
  };
  const compactToolItems: ActionMenuItem[] = [
    { key: 'capture', label: 'Chụp ảnh PNG', disabled: !ready || busy || loading, onSelect: screenshot },
    {
      key: 'three',
      label: threeEnabled ? 'Tắt hiệu ứng Three.js' : 'Hiệu ứng Three.js',
      active: threeEnabled,
      disabled: !ready || loading,
      onSelect: handleToggleThree,
    },
    { key: 'fullscreen', label: isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình', onSelect: () => onToggleFullscreen?.() },
    {
      key: 'area',
      label: 'Khoanh vùng',
      active: mode === 'area',
      disabled: !ready || loading || busy || (mode !== 'select' && mode !== 'area'),
      onSelect: handleToggleArea,
    },
    {
      key: 'overview',
      label: 'Toàn cảnh',
      disabled: !ready || loading || busy || mode !== 'select',
      onSelect() {
        setIs3DPitch(false);
        overview();
      },
    },
    { key: 'street', label: 'Tầm phố', disabled: !ready, onSelect: handleStreetLevel },
    { key: 'rotate-left', label: 'Xoay trái 45°', disabled: !ready, onSelect: () => handleRotate(-45) },
    { key: 'rotate-right', label: 'Xoay phải 45°', disabled: !ready, onSelect: () => handleRotate(45) },
    { key: 'reset-view', label: 'Đặt lại góc nhìn', disabled: !ready, onSelect: handleResetView },
    { key: 'guide', label: 'Hướng dẫn', onSelect: () => setGuideOpen(true) },
  ];
  // Phones keep only five buttons on the bar; drawing joins the shared tool list in the "…" menu.
  const phoneToolByKey = new Map(compactToolItems.map(item => [item.key, item]));
  if (canLink && mayWriteTerritory)
    phoneToolByKey.set('draw', {
      key: 'draw',
      label: 'Vẽ khối nhà',
      disabled: !ready || loading || busy || mode !== 'select',
      onSelect: handleStartDraw,
    });
  const phoneToolItems = PHONE_TOOL_ORDER.flatMap(key => phoneToolByKey.get(key) ?? []);
  const temporaryCount = temporaryHouseholds.length.toLocaleString('vi-VN');
  const showTemporaryWarning = layers.temporaryHouseholds && temporaryHouseholds.length > 0;
  // A list left open must not come back on its own when the warning reappears.
  useEffect(() => {
    if (!showTemporaryWarning || !phoneToolbar) setTemporaryListOpen(false);
  }, [showTemporaryWarning, phoneToolbar]);
  useEffect(() => {
    if (!temporaryListOpen) setTemporaryFilter('');
  }, [temporaryListOpen]);
  const deferredTemporaryFilter = useDeferredValue(temporaryFilter);
  const temporaryListed = useMemo(
    () =>
      deferredTemporaryFilter.trim()
        ? searchHouseholds(temporaryHouseholds, deferredTemporaryFilter, TEMPORARY_LIST_LIMIT)
        : temporaryHouseholds.slice(0, TEMPORARY_LIST_LIMIT),
    [temporaryHouseholds, deferredTemporaryFilter],
  );
  const temporaryHidden = deferredTemporaryFilter.trim() ? 0 : Math.max(0, temporaryHouseholds.length - TEMPORARY_LIST_LIMIT);
  const scopePicker =
    threeEnabled && access.global && territoryShapes.length === 0 && realHamlets.length > 0 ? (
      <label className="field-scope-picker">
        <span className="field-scope-picker-label">Phạm vi ấp:</span>
        <select aria-label="Phạm vi ấp áp dụng Three.js" value={effectiveScopeHamletId} onChange={e => handleScopeChange(e.target.value)}>
          {realHamlets.map(f => (
            <option key={String(f.properties?.hamletId)} value={String(f.properties?.hamletId)}>
              {String(f.properties?.name)}
            </option>
          ))}
          <option value="ALL">Toàn xã Bà Điểm ({houses.length.toLocaleString('vi-VN')} nhà)</option>
        </select>
      </label>
    ) : null;
  const layersContent = (
    <>
      {phoneToolbar && scopePicker}
      {(
        [
          ['satellite', 'Ảnh vệ tinh'],
          ['map', 'Bản đồ đường phố (trên vệ tinh)'],
          ['darkStreets', 'Đường phố nền tối (cần Internet)'],
          ['boundary', 'Ranh giới xã'],
          ['hamlets', 'Ranh giới ấp / phạm vi được giao'],
          ['roads', 'Mặt đường'],
          ['buildings', 'Công trình'],
          ['occupied', 'Nhà có thông tin hộ dân'],
          ['empty', 'Nhà chưa có hộ dân'],
          ['households', 'Điểm hộ dân'],
          ['temporaryHouseholds', 'Hộ dân — vị trí tạm'],
        ] as [keyof typeof layers, string][]
      ).map(([key, label]) => (
        <label key={key} className="field-layer-check">
          <input type="checkbox" checked={layers[key]} onChange={() => toggle(key)} />
          <span>{label}</span>
        </label>
      ))}
      <label className="field-layer-select">
        <span>Hiển thị công trình</span>
        <select
          value={representation}
          onChange={e => {
            setRepresentation(e.target.value as '3d' | 'point');
          }}
        >
          <option value="3d">Khối nhà 3D</option>
          <option value="point">Điểm (Point)</option>
        </select>
      </label>
      <label className="field-layer-select">
        <span>Trạng thái hộ dân</span>
        <select
          value={status}
          onChange={e => {
            setStatus(e.target.value as typeof status);
          }}
        >
          <option value="all">Tất cả</option>
          {Object.entries(STATUS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="field-layer-select">
        <span>Tô màu theo</span>
        <select value={theme} onChange={e => setTheme(e.target.value as BuildingTheme)}>
          {Object.entries(BUILDING_THEMES).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="field-legend" role="list" aria-label={`Chú giải màu: ${BUILDING_THEMES[theme]}`}>
        {themeLegend.map(item => (
          <span key={item.label} className="field-legend-item" role="listitem">
            <i style={{ background: item.color }} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>
      {theme === 'category' && (
        <small>
          Nhà nhiều hộ lấy màu của diện cao nhất (đối tượng &gt; đảng viên &gt; CB hưu trí, CCB).
          {categories?.subjectsVisible === false ? ' Nhà đối tượng chỉ hiện với cán bộ được cấp quyền xem đối tượng.' : ''}
        </small>
      )}
      {threeEnabled && (
        <details className="field-notice-more field-three-status" role="status">
          <summary>
            {threeActive ? 'Hiệu ứng Three.js đang bật' : 'Đang chuẩn bị hiệu ứng Three.js…'} ·{' '}
            <strong>{threeHouses.length.toLocaleString('vi-VN')}</strong> công trình
          </summary>
          <span>
            Áp dụng cho công trình thuộc phạm vi quản lý (chiều cao theo dữ liệu, tối đa 20 tầng, mái ngói/mái bằng); công trình ngoài phạm
            vi giữ nguyên · Thuộc tính minh họa từ GeoJSON dùng chung, không phải khảo sát thực tế.
          </span>
        </details>
      )}
    </>
  );
  const dialogPortalContainer = typeof document !== 'undefined' ? document.fullscreenElement || document.body : null;

  return (
    <div className="field-house-map">
      {screenshotBlob && <MapCapturePreview blob={screenshotBlob} onClose={() => setScreenshotBlob(null)} />}
      <header>
        <div className="field-header-brand">
          <strong>Bản đồ không gian 3D thực địa</strong>
          <span className="field-count-badge">
            {loading ? 'Đang tải công trình…' : `${houses.length.toLocaleString('vi-VN')} công trình`}
          </span>
        </div>
        {showQuickSearch && (
          <div ref={quickSearchBoxRef} id="field-quick-search" className="field-quick-search">
            <input
              ref={quickSearchInputRef}
              type="search"
              aria-label="Tìm nhanh hộ dân trên bản đồ 3D"
              placeholder="Tìm chủ hộ, số nhà + đường, cơ sở, tọa độ…"
              value={quickSearch}
              role="combobox"
              aria-expanded={quickMatches.length > 0}
              aria-controls="field-quick-results"
              aria-activedescendant={quickMatches.length ? `field-quick-${quickMatches[quickActive]?.id}` : undefined}
              autoComplete="off"
              onChange={e => setQuickSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') {
                  if (phoneToolbar && !quickSearch) {
                    closePhoneSearch();
                    return;
                  }
                  setQuickSearch('');
                }
                const coordinate = parseCoordinateQuery(quickSearch);
                if (e.key === 'Enter' && coordinate) {
                  e.preventDefault();
                  goToCoordinate(coordinate);
                  return;
                }
                if (!quickMatches.length) return;
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const step = e.key === 'ArrowDown' ? 1 : -1;
                  const nextIndex = (quickActive + step + quickMatches.length) % quickMatches.length;
                  setQuickActive(nextIndex);
                  document.getElementById(`field-quick-${quickMatches[nextIndex].id}`)?.scrollIntoView?.({ block: 'nearest' });
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToHousehold(quickMatches[quickActive] ?? quickMatches[0]);
                }
              }}
            />
            {quickMatches.length > 0 && (
              <div id="field-quick-results" className="field-quick-results" role="listbox" aria-label="Gợi ý hộ dân trên bản đồ">
                {quickMatches.map((h, index) => {
                  const bId = buildingByHouseholdId.get(h.id);
                  return (
                    <button
                      key={h.id}
                      id={`field-quick-${h.id}`}
                      type="button"
                      role="option"
                      aria-selected={index === quickActive}
                      tabIndex={-1}
                      className={index === quickActive ? 'field-quick-item field-quick-item-active' : 'field-quick-item'}
                      onMouseEnter={() => setQuickActive(index)}
                      onClick={() => jumpToHousehold(h)}
                    >
                      <strong>
                        <i className="field-status-dot" style={{ background: COLORS[h.status] }} aria-hidden="true" />
                        {h.ownerName}
                      </strong>
                      <span>
                        {h.code} · {h.houseNumber} {h.street} · {bId ? 'Đã gắn khối nhà 3D' : 'Điểm tọa độ'}
                      </span>
                    </button>
                  );
                })}
                {quickMatches.length === QUICK_RESULT_LIMIT && (
                  <small className="field-quick-more">Hiện {QUICK_RESULT_LIMIT} kết quả đầu — gõ thêm để thu hẹp.</small>
                )}
              </div>
            )}
            {quickCoordinate && (
              <div className="field-quick-results" role="listbox" aria-label="Đi tới tọa độ">
                <button
                  type="button"
                  role="option"
                  aria-selected
                  className="field-quick-item field-quick-item-active"
                  onClick={() => goToCoordinate(quickCoordinate)}
                >
                  <strong>Đi tới tọa độ</strong>
                  <span>
                    {quickCoordinate[1].toFixed(6)}, {quickCoordinate[0].toFixed(6)} · Enter để bay tới và cắm ghim
                  </span>
                </button>
              </div>
            )}
            {!quickCoordinate && deferredQuickSearch.trim() && quickMatches.length === 0 && (
              <div className="field-quick-results" role="status">
                <small className="field-quick-more">Không tìm thấy hộ dân phù hợp trong phạm vi bản đồ.</small>
              </div>
            )}
          </div>
        )}
        {!phoneToolbar && scopePicker}
        <div
          className={`field-map-actions${compactToolbar ? ' field-map-actions--compact' : ''}${phoneToolbar ? ' field-map-actions--phone' : ''}`}
          role="toolbar"
          aria-label="Điều khiển bản đồ 3D"
        >
          {phoneToolbar ? (
            <>
              <button
                type="button"
                aria-pressed={is3DPitch}
                aria-label="2D/3D"
                title={is3DPitch ? 'Chuyển sang nhìn 2D từ trên' : 'Chuyển sang góc nghiêng 3D'}
                disabled={!ready}
                onClick={handleToggle2D3D}
              >
                2D/3D
              </button>
              {navigation && (
                <button
                  type="button"
                  aria-pressed={nav.locating}
                  aria-label={nav.locating ? 'Tắt vị trí của tôi' : 'Vị trí của tôi'}
                  disabled={!ready}
                  title="Hiện vị trí hiện tại của tôi trên bản đồ (vị trí chỉ dùng trên thiết bị này)"
                  onClick={nav.toggleLocating}
                >
                  {nav.locating ? 'Tắt vị trí' : 'Vị trí của tôi'}
                </button>
              )}
              <button
                ref={phoneSearchButtonRef}
                type="button"
                aria-expanded={phoneSearchOpen}
                aria-controls={phoneSearchOpen ? 'field-quick-search' : undefined}
                title="Tìm chủ hộ, số nhà + đường, cơ sở, tọa độ"
                onClick={() => {
                  if (phoneSearchOpen) setQuickSearch('');
                  setPhoneSearchOpen(open => !open);
                }}
              >
                Tìm
              </button>
              <button type="button" aria-expanded={layersOpen} title="Layer & bộ lọc" onClick={() => setLayersOpen(prev => !prev)}>
                Lớp
              </button>
              <ActionMenu label="…" ariaLabel="Công cụ khác" align="right" items={phoneToolItems} className="field-tools-menu" />
            </>
          ) : compactToolbar ? (
            <>
              <button
                type="button"
                aria-pressed={is3DPitch}
                aria-label="2D/3D"
                title={is3DPitch ? 'Chuyển sang nhìn 2D từ trên' : 'Chuyển sang góc nghiêng 3D'}
                disabled={!ready}
                onClick={handleToggle2D3D}
              >
                2D/3D
              </button>
              {navigation && (
                <button
                  type="button"
                  aria-pressed={nav.locating}
                  aria-label={nav.locating ? 'Tắt vị trí của tôi' : 'Vị trí của tôi'}
                  disabled={!ready}
                  title="Hiện vị trí hiện tại của tôi trên bản đồ (vị trí chỉ dùng trên thiết bị này)"
                  onClick={nav.toggleLocating}
                >
                  {nav.locating ? 'Tắt vị trí' : 'Vị trí của tôi'}
                </button>
              )}
              {canLink && mayWriteTerritory && (
                <button
                  type="button"
                  className="field-btn-accent"
                  disabled={!ready || loading || busy || mode !== 'select'}
                  onClick={handleStartDraw}
                >
                  + Vẽ nhà
                </button>
              )}
              <button type="button" aria-expanded={layersOpen} aria-label="Layer & bộ lọc" onClick={() => setLayersOpen(prev => !prev)}>
                Lớp &amp; lọc
              </button>
              <ActionMenu label="Công cụ" align="right" items={compactToolItems} className="field-tools-menu" />
            </>
          ) : (
            <>
              <div className="field-tool-group" role="group" aria-label="Góc nhìn">
                <button
                  type="button"
                  title="Toàn cảnh từ trên cao"
                  aria-label="Toàn cảnh từ trên cao"
                  disabled={!ready || loading || busy || mode !== 'select'}
                  onClick={() => {
                    setIs3DPitch(false);
                    overview();
                  }}
                >
                  Toàn cảnh
                </button>
                <button
                  type="button"
                  aria-label="Nhìn từ trên"
                  disabled={!ready}
                  onClick={() => {
                    setIs3DPitch(false);
                    mapRef.current?.easeTo({ pitch: 0, bearing: 0 });
                  }}
                >
                  Từ trên
                </button>
                <button
                  type="button"
                  aria-label="Góc nghiêng 3D"
                  disabled={!ready}
                  onClick={() => {
                    setIs3DPitch(true);
                    mapRef.current?.easeTo({ pitch: 55 });
                  }}
                >
                  Nghiêng 3D
                </button>
                <button
                  type="button"
                  aria-label="Nhìn ngang tầm phố"
                  title="Nhìn ngang tầm phố, lấy công trình đang chọn làm tâm"
                  disabled={!ready}
                  onClick={handleStreetLevel}
                >
                  Tầm phố
                </button>
                {([-45, 45] as const).map(step => (
                  <button
                    key={step}
                    type="button"
                    aria-label={step < 0 ? 'Xoay trái 45 độ' : 'Xoay phải 45 độ'}
                    title={selected ? 'Xoay quanh công trình đang chọn' : 'Xoay bản đồ'}
                    disabled={!ready}
                    onClick={() => handleRotate(step)}
                  >
                    {step < 0 ? '⟲' : '⟳'}
                  </button>
                ))}
                <button type="button" aria-label="Đặt lại góc nhìn" disabled={!ready} onClick={handleResetView}>
                  Đặt lại
                </button>
              </div>
              <div className="field-tool-group" role="group" aria-label="Thu phóng">
                <button type="button" disabled={!ready} aria-label="Phóng to" onClick={() => mapRef.current?.zoomIn()}>
                  +
                </button>
                <button type="button" disabled={!ready} aria-label="Thu nhỏ" onClick={() => mapRef.current?.zoomOut()}>
                  −
                </button>
              </div>
              <div className="field-tool-group" role="group" aria-label="Công cụ">
                {canLink && mayWriteTerritory && (
                  <button
                    type="button"
                    className="field-btn-accent"
                    disabled={!ready || loading || busy || mode !== 'select'}
                    onClick={handleStartDraw}
                  >
                    + Vẽ khối nhà
                  </button>
                )}
                <button
                  type="button"
                  aria-pressed={mode === 'area'}
                  aria-label="Khoanh vùng để thống kê hộ dân"
                  disabled={!ready || loading || busy || (mode !== 'select' && mode !== 'area')}
                  onClick={handleToggleArea}
                >
                  Khoanh vùng
                </button>
                <button type="button" disabled={!ready || busy || loading} onClick={screenshot}>
                  Chụp ảnh PNG
                </button>
              </div>
              {navigation && (
                <div className="field-tool-group" role="group" aria-label="Định vị">
                  <button
                    type="button"
                    aria-pressed={nav.locating}
                    disabled={!ready}
                    title="Hiện vị trí hiện tại của tôi trên bản đồ (vị trí chỉ dùng trên thiết bị này)"
                    onClick={nav.toggleLocating}
                  >
                    {nav.locating ? 'Tắt vị trí của tôi' : 'Vị trí của tôi'}
                  </button>
                </div>
              )}
              <div className="field-tool-group" role="group" aria-label="Hiển thị">
                <button type="button" aria-pressed={threeEnabled} disabled={!ready || loading} onClick={handleToggleThree}>
                  {threeEnabled ? 'Tắt hiệu ứng Three.js' : 'Hiệu ứng Three.js'}
                </button>
                <button type="button" onClick={onToggleFullscreen}>
                  {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
                </button>
              </div>
            </>
          )}
        </div>
        {phoneToolbar && showTemporaryWarning && (
          <button
            type="button"
            className="field-temporary-chip"
            aria-haspopup="dialog"
            aria-expanded={temporaryListOpen}
            aria-label={`${temporaryCount} hộ chưa khớp khối nhà`}
            title="Điểm cam là vị trí tạm, chưa xác minh; chưa liên kết khối nhà"
            onClick={() => setTemporaryListOpen(true)}
          >
            <span aria-hidden="true">●</span>
            {temporaryCount}
          </button>
        )}
      </header>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="field-notice">
          {notice}
        </p>
      )}
      {autoLinkError && (
        <p role="alert" className="field-error">
          Chưa lưu được liên kết tự nhận diện. Các hộ này vẫn giữ point và được đánh dấu chưa lưu.
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              autoLinkAttemptsRef.current.clear();
              setAutoLinkRetry(value => value + 1);
            }}
          >
            Thử lưu lại
          </button>
        </p>
      )}
      {!loading && !access.global && !access.territories.length && (
        <details className="field-notice field-notice-more">
          <summary>Chế độ chỉ xem</summary>
          <span>
            Chỉ xem hình khối toàn xã và hồ sơ hộ dân được giao. Chưa có ranh giới ấp được phân quyền để cho phép thao tác vị trí.
          </span>
        </details>
      )}
      {!phoneToolbar && showTemporaryWarning && (
        <p className="field-temporary-notice">
          <span aria-hidden="true">●</span> {temporaryCount} hộ/nhóm địa chỉ · Điểm cam là vị trí tạm, chưa xác minh; chưa liên kết khối
          nhà.
        </p>
      )}
      <div className="field-map-body">
        <div ref={containerRef} className="field-map-canvas" />
        {phoneToolbar && loading && (
          <span className="field-count-badge field-phone-loading" role="status">
            Đang tải…
          </span>
        )}
        <div ref={tooltipRef} className="field-hover-tip" role="tooltip" hidden />
        <div className="field-mouse-help">
          Kéo chuột trái: di chuyển · Kéo chuột phải ngang: xoay · Kéo chuột phải dọc: nghiêng · Lăn chuột: zoom tại con trỏ
          <br />
          Có thể giữ Ctrl + kéo chuột trái để xoay/nghiêng. Click để chọn nhà; khi vẽ, click để thêm đỉnh.
        </div>
        <div className="field-touch-help">Một ngón: di chuyển · Hai ngón: chụm để zoom, xoay hoặc kéo dọc để nghiêng</div>
        {navigation && <NavigationCard nav={nav} findPlaces={findPlaces} />}
        {phoneSheet && layersOpen ? (
          <>
            <details className="field-layers field-layers--phone-hidden" open={false}>
              <summary>Layer & bộ lọc</summary>
            </details>
            <ResponsiveDialog
              open={layersOpen}
              onClose={() => setLayersOpen(false)}
              title="Layer & bộ lọc"
              size="sm"
              portalContainer={dialogPortalContainer}
              className="field-layers-dialog"
            >
              <div className="field-layers-sheet-body">{layersContent}</div>
            </ResponsiveDialog>
          </>
        ) : (
          <details
            className={`field-layers${phoneSheet ? ' field-layers--phone-hidden' : ''}`}
            open={layersOpen}
            onToggle={event => setLayersOpen(event.currentTarget.open)}
          >
            <summary>Layer & bộ lọc</summary>
            {layersContent}
          </details>
        )}
        <ResponsiveDialog
          open={phoneToolbar && showTemporaryWarning && temporaryListOpen}
          onClose={() => setTemporaryListOpen(false)}
          title="Hộ chưa khớp khối nhà"
          size="sm"
          portalContainer={dialogPortalContainer}
          className="field-temporary-dialog"
        >
          <p className="field-temporary-dialog-note">
            {temporaryCount} hộ/nhóm địa chỉ · Điểm cam là vị trí tạm, chưa xác minh; chưa liên kết khối nhà.
          </p>
          <input
            type="search"
            className="field-temporary-filter"
            aria-label="Lọc theo tên chủ hộ, địa chỉ"
            placeholder="Lọc theo tên chủ hộ, địa chỉ"
            autoComplete="off"
            value={temporaryFilter}
            onChange={e => setTemporaryFilter(e.target.value)}
          />
          <ul className="field-temporary-list">
            {temporaryListed.map(h => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => {
                    setTemporaryListOpen(false);
                    jumpToHousehold(h);
                  }}
                >
                  <strong>{h.ownerName}</strong>
                  <span>
                    {h.code} · {h.houseNumber} {h.street}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {temporaryHidden > 0 && (
            <p className="field-temporary-dialog-note">Còn {temporaryHidden.toLocaleString('vi-VN')} hộ, nhập để lọc</p>
          )}
          {deferredTemporaryFilter.trim() && temporaryListed.length === 0 && (
            <p className="field-temporary-dialog-note" role="status">
              Không có hộ phù hợp.
            </p>
          )}
          {deferredTemporaryFilter.trim() && temporaryListed.length === TEMPORARY_LIST_LIMIT && (
            <p className="field-temporary-dialog-note">Hiện {TEMPORARY_LIST_LIMIT} kết quả đầu — gõ thêm để thu hẹp.</p>
          )}
        </ResponsiveDialog>
        <ResponsiveDialog
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          title="Hướng dẫn thao tác bản đồ 3D"
          size="sm"
          portalContainer={dialogPortalContainer}
          className="field-guide-dialog"
        >
          <ul className="field-guide-list">
            <li>
              <strong>Cảm ứng:</strong> Một ngón để di chuyển; hai ngón chụm để thu phóng, xoay hoặc kéo dọc để nghiêng 3D.
            </li>
            <li>
              <strong>Chuột:</strong> Kéo chuột trái để di chuyển; kéo chuột phải (hoặc Ctrl + chuột trái) để xoay và nghiêng; lăn chuột để
              thu phóng.
            </li>
            <li>
              <strong>Chọn &amp; vẽ:</strong> Chạm vào khối nhà để xem hồ sơ hộ dân; khi vẽ khối nhà hoặc khoanh vùng, chạm từng đỉnh rồi
              bấm Lưu (nhấn Esc để thoát khoanh vùng).
            </li>
          </ul>
        </ResponsiveDialog>
        {mode === 'draw' && (
          <aside className="field-panel">
            <h3>Vẽ khối nhà Polygon</h3>
            <p>Click lần lượt các đỉnh trên bản đồ. Khi lưu, cạnh cuối sẽ nối về đỉnh đầu.</p>
            <div className="field-draw-status">
              <span>{draft.length} đỉnh</span>
              <button type="button" disabled={!draft.length || busy} onClick={() => setDraft(prev => prev.slice(0, -1))}>
                Bỏ đỉnh cuối
              </button>
            </div>
            <label>
              Tên công trình
              <input value={name} maxLength={255} onChange={e => setName(e.target.value)} />
            </label>
            <div className="field-form-grid-2">
              <label>
                Số tầng
                <input
                  type="number"
                  min={1}
                  max={MAX_BUILDING_FLOORS}
                  value={floors}
                  onChange={e => {
                    const v = Number(e.target.value);
                    setFloors(v);
                    if (Number.isFinite(v) && v >= 1) setHeight(Math.min(MAX_BUILDING_HEIGHT, v * 3.5));
                  }}
                />
              </label>
              <label>
                Chiều cao (m)
                <input
                  type="number"
                  min={0.5}
                  max={MAX_BUILDING_HEIGHT}
                  step={0.5}
                  value={height}
                  onChange={e => setHeight(Number(e.target.value))}
                />
              </label>
            </div>
            <label>
              Màu khối nhà
              <input type="color" value={color} onChange={e => setColor(e.target.value)} />
            </label>
            <div className="field-panel-actions">
              <button
                type="button"
                className="field-primary"
                disabled={busy || draft.length < 3}
                onClick={() =>
                  void act(async () => {
                    const problem = validateDraft(draft);
                    if (problem) throw Error(problem);
                    const invalidProperties = validateBuildingProperties({ buildingId: '', height, floors, name, color });
                    if (invalidProperties) throw Error(invalidProperties);
                    const id = `custom-${crypto.randomUUID()}`;
                    await persist({
                      type: 'Feature',
                      id,
                      geometry: { type: 'Polygon', coordinates: [[...draft, draft[0]]] },
                      properties: { buildingId: id, height, floors, name, color, estimated: false, householdIds: [] },
                    });
                    setSelectedId(id);
                    setDraft([]);
                    setMode('select');
                    setNotice('Đã lưu khối nhà vào cơ sở dữ liệu.');
                  })
                }
              >
                {busy ? 'Đang lưu…' : 'Lưu khối nhà'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setMode('select');
                  setDraft([]);
                }}
              >
                Hủy vẽ
              </button>
            </div>
          </aside>
        )}
        {mode === 'area' && (
          <aside className="field-panel" aria-label="Thống kê theo vùng">
            <h3>Thống kê theo vùng</h3>
            <p>Bấm lần lượt các đỉnh quanh khu vực cần xem (từ 3 đỉnh). Nhấn Esc để thoát.</p>
            <div className="field-draw-status">
              <span>{draft.length} đỉnh</span>
              <button type="button" disabled={!draft.length} onClick={() => setDraft(prev => prev.slice(0, -1))}>
                Bỏ đỉnh cuối
              </button>
            </div>
            {area && (
              <div role="status">
                <dl className="field-area-stats">
                  <div>
                    <dt>Công trình</dt>
                    <dd>{area.buildingIds.length.toLocaleString('vi-VN')}</dd>
                  </div>
                  <div>
                    <dt>Có hộ dân</dt>
                    <dd>{area.occupiedBuildings.toLocaleString('vi-VN')}</dd>
                  </div>
                  <div>
                    <dt>Hộ dân</dt>
                    <dd>{area.households.length.toLocaleString('vi-VN')}</dd>
                  </div>
                  <div>
                    <dt>Nhân khẩu</dt>
                    <dd>{area.residents.toLocaleString('vi-VN')}</dd>
                  </div>
                </dl>
                <div className="field-legend" role="list" aria-label="Số hộ theo trạng thái trong vùng">
                  {(Object.keys(STATUS) as HouseholdStatus[]).map(key => (
                    <span key={key} className="field-legend-item" role="listitem">
                      <i style={{ background: COLORS[key] }} aria-hidden="true" />
                      {STATUS[key]}: {area.byStatus[key]}
                    </span>
                  ))}
                </div>
                {area.looseHouseholds > 0 && <small>Trong đó {area.looseHouseholds} hộ chưa gắn với công trình nào.</small>}
                {area.households.slice(0, MAX_AREA_ROWS).map(h => (
                  <button key={h.id} type="button" className="field-household" onClick={() => onSelect(h)}>
                    <span className="field-household-main">
                      <i className="field-status-dot" style={{ background: COLORS[h.status] }} aria-hidden="true" />
                      {h.ownerName} · {h.code}
                    </span>
                    <span className="field-household-sub">
                      {[`${h.houseNumber} ${h.street}`.trim(), `${h.residentsCount || 0} nhân khẩu`].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                ))}
                {area.households.length > MAX_AREA_ROWS && (
                  <small>
                    Hiện {MAX_AREA_ROWS} hộ đầu trong {area.households.length.toLocaleString('vi-VN')} hộ; thu nhỏ vùng để xem hết.
                  </small>
                )}
              </div>
            )}
            <div className="field-panel-actions">
              <button type="button" disabled={!draft.length} onClick={() => setDraft([])}>
                Xoá vùng
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('select');
                  setDraft([]);
                }}
              >
                Đóng
              </button>
            </div>
          </aside>
        )}
        {selected && mode !== 'draw' && mode !== 'area' && (
          <aside className="field-panel" aria-label="Thông tin công trình">
            <div className="field-panel-heading">
              <h3>{canManageSelected ? selected.properties.name || 'Công trình đã chọn' : 'Công trình · Chỉ xem hình khối'}</h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setSelectedId('');
                  setMode('select');
                }}
              >
                Đóng
              </button>
            </div>
            <div className="field-meta-card">
              <p className="field-meta-title">{selectedTitle}</p>
              <p className="field-id">{selectedId}</p>
              <BuildingPhotoStrip
                key={selectedId}
                house={selected}
                // View-only users see the photos but no photo controls.
                canManage={canLink && canManageSelected}
                portalContainer={dialogPortalContainer}
                onPhotosChanged={() => refreshFacadePhotos(selected.properties.buildingId)}
                // Called only after the server refused an upload with 409 (no saved record yet).
                onBeforeUpload={async () => {
                  await persist(selected);
                }}
              />
              <div className="field-meta-row">
                <p>
                  Chiều cao: {selected.properties.height.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m
                  {selectedLevels ? ` · ${selectedLevels} tầng` : ''}
                </p>
                <button type="button" onClick={zoomSelected}>
                  Zoom tới khối nhà
                </button>
              </div>
              <HeightSourceBadge source={selectedHeightSource} />
              {navigation && (
                <button
                  type="button"
                  className="field-primary"
                  disabled={!ready || (nav.target?.buildingId === selectedId && nav.status !== 'arrived')}
                  onClick={() => navigateToHouse(selected)}
                >
                  {nav.target?.buildingId === selectedId && nav.status !== 'arrived'
                    ? 'Đang chỉ đường tới khối nhà này'
                    : 'Đi tới khối nhà'}
                </button>
              )}
            </div>
            {mode === 'select' && canLink && canManageSelected && (
              <ConfirmFloorsControl
                key={`floors-${selectedId}`}
                house={selected}
                busy={busy}
                onSave={async updated => {
                  let failed = false;
                  await act(async () => {
                    try {
                      await persist(updated);
                    } catch (err) {
                      failed = true;
                      throw err;
                    }
                    setNotice(`Đã xác nhận ${updated.properties.levels} tầng cho khối nhà.`);
                  });
                  // act() reports the reason on the map; the control also needs to know so it can say the count was not saved.
                  if (failed) throw Error('Chưa lưu được số tầng.');
                }}
              />
            )}
            {mode === 'select' && canLink && canManageSelected && (
              <FieldHousePropertiesEditor
                // A confirmed floor count restarts the editor so its draft cannot save the old height back.
                key={`${selectedId}:${selected.properties.heightSource === 'manual' ? selected.properties.levels : ''}`}
                house={selected}
                busy={busy}
                onSave={updated =>
                  act(async () => {
                    await persist(updated);
                    setNotice('Đã lưu thuộc tính khối nhà.');
                  })
                }
              />
            )}
            {!canManageSelected && (
              <p>
                {selected.properties.accessReason === 'linked-household-outside-scope'
                  ? 'Công trình có liên kết hộ dân ngoài phạm vi hồ sơ được giao. Chưa thể thao tác; cần quản trị viên kiểm tra lại liên kết và địa bàn của hộ dân.'
                  : 'Ngoài phạm vi thao tác hoặc chưa xác minh được ranh giới ấp. Không được thêm hộ, liên kết hay di chuyển công trình.'}
              </p>
            )}
            {canManageSelected && (
              <>
                <p>{savedLinked.length ? `${savedLinked.length} hộ dân đã liên kết` : 'Chưa có liên kết hộ dân đã lưu'}</p>
                {savedLinked.length > 0 && (
                  <small>Tổng {savedLinked.reduce((sum, h) => sum + (h.residentsCount || 0), 0)} nhân khẩu trong công trình này.</small>
                )}
                {savedLinked.map(h => {
                  // A verified point inside this footprint is re-linked automatically, so removing it would not last:
                  // that link is fixed by correcting the household's coordinates, not here.
                  const matchedByPoint =
                    !h.coordinatesEstimated &&
                    h.coordinateMethod !== 'RANDOM_WITHIN_TC2' &&
                    h.coordinates?.every(Number.isFinite) &&
                    containsHousePoint(selected.geometry, [h.coordinates[1], h.coordinates[0]]);
                  return (
                    <div key={h.id} className="field-linked-row">
                      <button type="button" className="field-household" onClick={() => onSelect(h)}>
                        <span className="field-household-main">
                          <i className="field-status-dot" style={{ background: COLORS[h.status] }} aria-hidden="true" />
                          {h.ownerName} · {h.code} · {STATUS[h.status]}
                        </span>
                        <span className="field-household-sub">
                          {[`${h.houseNumber} ${h.street}`.trim(), `${h.residentsCount || 0} nhân khẩu`, h.ownerPhone]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </button>
                      {canLink && matchedByPoint && <small>Khớp theo tọa độ đã xác minh</small>}
                      {canLink && !matchedByPoint && (
                        <button
                          type="button"
                          className={unlinkId === h.id ? 'field-unlink field-unlink-confirm' : 'field-unlink'}
                          disabled={busy}
                          aria-label={unlinkId === h.id ? `Xác nhận gỡ liên kết hộ ${h.code}` : `Gỡ liên kết hộ ${h.code}`}
                          onClick={() => {
                            if (unlinkId !== h.id) {
                              setUnlinkId(h.id);
                              return;
                            }
                            void act(async () => {
                              const next = {
                                ...selected,
                                properties: {
                                  ...selected.properties,
                                  householdIds: (selected.properties.householdIds ?? []).filter(id => id !== h.id),
                                },
                              };
                              await persist(next);
                              setUnlinkId('');
                              setNotice(`Đã gỡ liên kết hộ ${h.code} khỏi công trình.`);
                            });
                          }}
                        >
                          {unlinkId === h.id ? 'Xác nhận gỡ' : 'Gỡ liên kết'}
                        </button>
                      )}
                    </div>
                  );
                })}
                {canManageSelected && pendingLinked.length > 0 && (
                  <>
                    <p>
                      {pendingLinked.length} hộ khớp tọa độ, {busy ? 'đang lưu liên kết…' : 'chưa lưu liên kết'}
                    </p>
                    {!canLink && <small>Cần quyền chỉnh sửa tọa độ để lưu liên kết tự nhận diện.</small>}
                    {pendingLinked.map(h => (
                      <button type="button" key={h.id} className="field-household" onClick={() => onSelect(h)}>
                        {h.ownerName} · {h.code} · Chưa lưu liên kết
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
            {mode === 'select' && canAdd && canManageSelected && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  try {
                    const [lng, lat] = insidePoint(selected);
                    onAdd([lat, lng]);
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              >
                Thêm hộ dân tại công trình
              </button>
            )}
            {mode === 'select' && canLink && canManageSelected && (
              <>
                <label>
                  Liên kết hộ dân đã có
                  <input
                    placeholder="Tên, mã hộ hoặc địa chỉ"
                    value={search}
                    onChange={e => {
                      setSearch(e.target.value);
                      setLinkId('');
                    }}
                  />
                </label>
                <select aria-label="Chọn hộ dân để liên kết" value={linkId} onChange={e => setLinkId(e.target.value)}>
                  <option value="">Chọn hộ dân ({candidates.length} kết quả đầu)</option>
                  {candidates.map(h => (
                    <option key={h.id} value={h.id}>
                      {h.ownerName} · {h.code}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="field-primary"
                  disabled={!linkId || busy}
                  onClick={() =>
                    void act(async () => {
                      // Linking is persisted independently of coordinates; moving the footprint keeps this relation.
                      const next = {
                        ...selected,
                        properties: {
                          ...selected.properties,
                          householdIds: [...new Set([...(selected.properties.householdIds ?? []), ...linked.map(h => h.id), linkId])],
                        },
                      };
                      // The server rejects duplicate explicit links transactionally.
                      await persist(next);
                      setLinkId('');
                      setNotice('Đã lưu liên kết hộ dân vào công trình.');
                    })
                  }
                >
                  {busy ? 'Đang lưu…' : 'Lưu liên kết hộ dân'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const [lng, lat] = centerOf(selected);
                    setMoveLng(lng.toFixed(7));
                    setMoveLat(lat.toFixed(7));
                    setMode('move');
                    setNotice('Click vị trí mới trên bản đồ hoặc nhập tọa độ rồi bấm Lưu.');
                  }}
                >
                  Di chuyển khối nhà
                </button>
              </>
            )}
            {mode === 'move' && canManageSelected && (
              <>
                <p>
                  Click vị trí mới hoặc nhập tâm khung bao. Giữ hình dạng, lỗ rỗng, chiều cao và liên kết hộ dân. Tọa độ GPS gốc của hộ
                  không thay đổi.
                </p>
                <div className="field-form-grid-2">
                  <label>
                    Vĩ độ
                    <input type="number" step="0.0000001" value={moveLat} onChange={e => setMoveLat(e.target.value)} />
                  </label>
                  <label>
                    Kinh độ
                    <input type="number" step="0.0000001" value={moveLng} onChange={e => setMoveLng(e.target.value)} />
                  </label>
                </div>
                <div className="field-panel-actions">
                  <button
                    type="button"
                    className="field-primary"
                    disabled={busy || !moveLat.trim() || !moveLng.trim()}
                    onClick={() =>
                      void act(async () => {
                        const moved = moveHouse(selected, Number(moveLng), Number(moveLat));
                        moved.properties = {
                          ...moved.properties,
                          householdIds: [...new Set([...(selected.properties.householdIds ?? []), ...linked.map(h => h.id)])],
                        };
                        await persist(moved);
                        setMode('select');
                        setNotice('Đã lưu vị trí mới và giữ liên kết hộ dân.');
                      })
                    }
                  >
                    {busy ? 'Đang lưu…' : 'Lưu vị trí khối nhà'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setMode('select')}>
                    Hủy di chuyển
                  </button>
                </div>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
