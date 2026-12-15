import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import FieldHouseMap from './FieldHouseMap';
import { resetRoadGraph } from '../navigation/roadData';
import { enrichHouseForThree } from './fieldHouseMapSupport';
import { FieldHouse } from '../utils/fieldHouseGeometry';
import { HouseholdFacility } from '../types';

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event?: unknown) => void>(),
  setLayoutProperty: vi.fn(),
  setFilter: vi.fn(),
  queryRenderedFeatures: vi.fn(),
  setData: vi.fn(),
  setHouseholdData: vi.fn(),
  setTemporaryData: vi.fn(),
  setHamletData: vi.fn(),
  setTerritoryData: vi.fn(),
  fitBounds: vi.fn(),
  mapOptions: vi.fn(),
  missingSources: new Set<string>(),
  addSource: vi.fn(),
  addLayer: vi.fn(),
  setPaintProperty: vi.fn(),
  easeTo: vi.fn(),
  effectsAttach: vi.fn(),
  effectsDisplay: vi.fn(),
  effectsHighlights: vi.fn(),
  effectsPhotos: vi.fn(),
  effectsDispose: vi.fn(),
  mapRemove: vi.fn(),
  flyTo: vi.fn(),
  markerAt: vi.fn(),
  zoom: 16,
}));
vi.mock('../three/field-effects.js', () => ({ attachFieldEffects: mocks.effectsAttach }));
// The photo strip has its own spec; here it only reports that the photos of the selected building changed.
vi.mock('./BuildingPhotoStrip', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ onPhotosChanged, canManage }: { onPhotosChanged?: () => void; canManage: boolean }) =>
      createElement(
        'button',
        { type: 'button', onClick: () => onPhotosChanged?.(), 'data-can-manage': String(canManage) },
        'Ảnh tòa nhà đã đổi',
      ),
  };
});
vi.mock('axios', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), isAxiosError: vi.fn(() => false) } }));
vi.mock('maplibre-gl', () => ({
  Map: class {
    addControl = vi.fn();
    addSource = mocks.addSource;
    addLayer = mocks.addLayer;
    setGlyphs = vi.fn();
    setSprite = vi.fn();
    remove = mocks.mapRemove;
    resize = vi.fn();
    easeTo = mocks.easeTo;
    doubleClickZoom = { enable: vi.fn(), disable: vi.fn() };
    scrollZoom = { setWheelZoomRate: vi.fn(), setZoomRate: vi.fn() };
    setPaintProperty = mocks.setPaintProperty;
    setLayoutProperty = mocks.setLayoutProperty;
    setFilter = mocks.setFilter;
    queryRenderedFeatures = mocks.queryRenderedFeatures;
    fitBounds = mocks.fitBounds;
    flyTo = mocks.flyTo;
    off = vi.fn();
    removeLayer = vi.fn();
    removeSource = vi.fn();
    constructor(options: unknown) {
      mocks.mapOptions(options);
    }
    on = (name: string, handler: (event?: unknown) => void) => {
      mocks.handlers.set(name, handler);
      return this;
    };
    getCanvas = () => ({ style: {} });
    getZoom = () => mocks.zoom;
    getBounds = () => ({ getWest: () => 105.9, getSouth: () => 9.9, getEast: () => 106.1, getNorth: () => 10.1 });
    getCenter = () => ({ lng: 106, lat: 10 });
    getBearing = () => 30;
    getLayer = () => ({});
    getSource = (id: string) =>
      mocks.missingSources.has(id)
        ? undefined
        : {
            setData:
              id === 'temporary-households'
                ? mocks.setTemporaryData
                : id === 'households'
                  ? mocks.setHouseholdData
                  : id === 'hamlets'
                    ? mocks.setHamletData
                    : id === 'assigned-territories'
                      ? mocks.setTerritoryData
                      : mocks.setData,
          };
  },
  NavigationControl: class {},
  Marker: class {
    setLngLat(at: unknown) {
      mocks.markerAt(at);
      return this;
    }
    addTo() {
      return this;
    }
    setRotation() {
      return this;
    }
    getElement() {
      return document.createElement('div');
    }
    remove() {}
  },
  setWorkerUrl: vi.fn(),
}));
const house: FieldHouse = {
  type: 'Feature',
  id: 'badiem-test',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [106, 10],
        [106.001, 10],
        [106.001, 10.001],
        [106, 10],
      ],
    ],
  },
  properties: { buildingId: 'badiem-test', height: 7 },
};
const household = {
  id: '1',
  code: 'HK-1',
  ownerName: 'Nguyễn A',
  houseNumber: '1',
  street: 'Đường A',
  coordinates: [11, 107],
  coordinatesEstimated: false,
  status: 'normal',
} as HouseholdFacility;
/** One test hamlet covering the test building; its file replaces the old commune-wide base file. */
const HAMLET_URL = '/content/data/houses/test.json?v=00000000';
const OTHER_HAMLET_URL = '/content/data/houses/other.json?v=11111111';
const TEST_INDEX = {
  version: 1,
  boundaryVersion: 'test',
  hamlets: [
    {
      id: 1,
      code: 'TEST',
      name: 'Ấp thử',
      file: 'test.json',
      bbox: [105.999, 9.999, 106.002, 10.002],
      count: 1,
      bytes: 1,
      sha256: '0'.repeat(64),
    },
    {
      id: 2,
      code: 'OTHER',
      name: 'Ấp khác',
      file: 'other.json',
      bbox: [107.5, 11.5, 107.6, 11.6],
      count: 0,
      bytes: 1,
      sha256: '1'.repeat(64),
    },
  ],
};
const isIndex = (url: unknown) => String(url).endsWith('/content/data/houses/index.json');
/** Waits for the first load, then moves the map so the viewport loader fetches the hamlets in view. */
async function showViewport(text: string) {
  await waitFor(() => expect(screen.queryByText('Đang tải công trình…')).toBeNull());
  act(() => {
    mocks.handlers.get('moveend')?.();
  });
  await screen.findByText(text);
}
async function mount(households = [household], canLink = true) {
  render(<FieldHouseMap households={households} canAdd canLink={canLink} onAdd={vi.fn()} onSelect={vi.fn()} />);
  act(() => {
    mocks.handlers.get('load')?.();
  });
  await showViewport('1 công trình');
}
function selectHouse() {
  mocks.queryRenderedFeatures.mockReturnValue([{ layer: { id: 'houses-3d' }, properties: { buildingId: 'badiem-test' } }]);
  act(() => {
    mocks.handlers.get('click')?.({ point: {}, lngLat: { lng: 106.0005, lat: 10.0004 } });
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  resetRoadGraph();
  mocks.handlers.clear();
  mocks.missingSources.clear();
  mocks.zoom = 16;
  mocks.effectsAttach.mockImplementation(() => ({
    ready: Promise.resolve({}),
    setDisplayState: mocks.effectsDisplay,
    setHighlights: mocks.effectsHighlights,
    setFacadePhotos: mocks.effectsPhotos,
    dispose: mocks.effectsDispose,
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  // Default tests assume desktop (>= 1280px); compact/mobile tests explicitly override matchMedia.
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
  vi.mocked(axios.get).mockImplementation(url =>
    Promise.resolve({
      data: isIndex(url)
        ? TEST_INDEX
        : String(url).endsWith('/access')
          ? { global: true, territories: [] }
          : { type: 'FeatureCollection', features: String(url).includes('/api/') ? [] : [house] },
    }),
  );
  vi.mocked(axios.put).mockImplementation((_url, data) => Promise.resolve({ data }));
  vi.mocked(axios.post).mockImplementation((_url, data) => Promise.resolve({ data: { type: 'FeatureCollection', features: data } }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe('field map controls', () => {
  const streetsLabel = 'Bản đồ đường phố (trên vệ tinh)';
  it('replaces every backdrop with the dark street view and restores them when turned off', async () => {
    const fetchStyle = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          version: 8,
          sources: { streets: { type: 'vector', url: 'https://example.test/planet' } },
          layers: [{ id: 'road', type: 'line', source: 'streets', 'source-layer': 'transportation' }],
        }),
    });
    vi.stubGlobal('fetch', fetchStyle);
    await mount([]);
    const darkLabel = 'Đường phố nền tối (cần Internet)';

    fireEvent.click(screen.getByRole('checkbox', { name: darkLabel }));
    await waitFor(() => expect(mocks.setLayoutProperty).toHaveBeenCalledWith('basemap-road', 'visibility', 'visible'));
    expect(fetchStyle).toHaveBeenCalledTimes(1);
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('satellite', 'visibility', 'none');
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('streets', 'visibility', 'none');
    expect(mocks.setPaintProperty).toHaveBeenCalledWith('ground', 'background-color', '#3a4036');

    mocks.setLayoutProperty.mockClear();
    fireEvent.click(screen.getByRole('checkbox', { name: darkLabel }));
    await waitFor(() => expect(mocks.setLayoutProperty).toHaveBeenCalledWith('satellite', 'visibility', 'visible'));
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('basemap-road', 'visibility', 'none');
  });

  it('adds the road surface below the buildings and toggles it from the layer panel', async () => {
    await mount([]);
    const roadCall = mocks.addLayer.mock.calls.find(([layer]) => layer.id === 'road-surface');
    // Opaque: overlapping segment and joint polygons would otherwise show darker beads.
    expect(roadCall?.[0]).toMatchObject({ type: 'fill', source: 'road-surface', paint: { 'fill-opacity': 1 } });
    expect(roadCall?.[1]).toBe('houses-3d-outside');
    const order = mocks.addLayer.mock.calls.map(([layer]) => layer.id);
    expect(order.indexOf('road-surface')).toBeLessThan(order.indexOf('houses-3d'));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Mặt đường' }));
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('road-surface', 'visibility', 'none');
  });

  it('keeps the map running when the roads fail to load', async () => {
    const original = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === '/api/gis/roads' ? Promise.reject(new Error('offline')) : original(url, config),
    );
    await mount([]);
    expect(mocks.addLayer.mock.calls.some(([layer]) => layer.id === 'road-surface')).toBe(true);
  });

  it('loads online streets only after the street layer is turned on', async () => {
    const fetchStyle = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          version: 8,
          sources: { streets: { type: 'vector', url: 'https://example.test/planet' } },
          layers: [{ id: 'road', type: 'line', source: 'streets', 'source-layer': 'transportation' }],
        }),
    });
    vi.stubGlobal('fetch', fetchStyle);
    await mount([]);
    expect(fetchStyle).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox', { name: streetsLabel }));
    await waitFor(() => expect(mocks.setLayoutProperty).toHaveBeenCalledWith('basemap-road', 'visibility', 'visible'));
    expect(fetchStyle).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Ảnh vệ tinh' }));
    await waitFor(() => expect(mocks.setPaintProperty).toHaveBeenCalledWith('ground', 'background-color', '#f2efe9'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ảnh vệ tinh' }));

    fireEvent.click(screen.getByRole('checkbox', { name: streetsLabel }));
    await waitFor(() => expect(mocks.setLayoutProperty).toHaveBeenCalledWith('basemap-road', 'visibility', 'none'));
  });

  it('keeps the offline map working when online streets are unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await mount([]);
    fireEvent.click(screen.getByRole('checkbox', { name: streetsLabel }));
    expect(await screen.findByText(/Không tải được nền đường phố trực tuyến/)).toBeTruthy();
    expect(screen.getByText('1 công trình')).toBeTruthy();
  });

  it('toggles the surrounding imagery together with the satellite layer', async () => {
    await mount([]);
    await waitFor(() => expect(mocks.setLayoutProperty).toHaveBeenCalledWith('satellite-context', 'visibility', 'visible'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ảnh vệ tinh' }));
    await waitFor(() => expect(mocks.setLayoutProperty).toHaveBeenCalledWith('satellite-context', 'visibility', 'none'));
  });

  const mountFramed = async (territories: unknown[], communeOverview: boolean) => {
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories }
            : { type: 'FeatureCollection', features: String(url).includes('/api/') ? [] : [house] },
      }),
    );
    render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} communeOverview={communeOverview} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
  };

  it('opens on the assigned hamlet in 3D for a hamlet-level user', async () => {
    await mountFramed([house], false);
    await waitFor(() => expect(mocks.fitBounds).toHaveBeenCalledTimes(1));
    expect(mocks.fitBounds).toHaveBeenCalledWith(
      [
        [106, 10],
        [106.001, 10.001],
      ],
      expect.objectContaining({ pitch: 55 }),
    );
  });

  it('opens on the whole commune from above for a commune-level user, even with an assigned hamlet', async () => {
    await mountFramed([house], true);
    await waitFor(() => expect(mocks.fitBounds).toHaveBeenCalledTimes(1));
    expect(mocks.fitBounds.mock.calls[0][0]).not.toEqual([
      [106, 10],
      [106.001, 10.001],
    ]);
    expect(mocks.fitBounds).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ pitch: 0, bearing: 0 }));
  });

  it('saves selected building properties through the existing permission-checked endpoint', async () => {
    await mount([], true);
    selectHouse();
    fireEvent.click(screen.getByText('Sửa thuộc tính khối nhà'));
    fireEvent.change(screen.getByLabelText('Số tầng'), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText('Màu mái'), { target: { value: '#aabbcc' } });
    fireEvent.submit(screen.getByText('Lưu thuộc tính khối nhà').closest('form')!);
    await screen.findByText('Đã lưu thuộc tính khối nhà.');
    const [url, payload] = vi.mocked(axios.put).mock.calls[0];
    expect(url).toBe('/api/gis/field-buildings/badiem-test');
    expect((payload as FieldHouse).geometry).toEqual(house.geometry);
    expect((payload as FieldHouse).properties).toMatchObject({ floors: 20, height: 70, roofColor: '#aabbcc', appearanceSource: 'manual' });
  });

  it('does not expose the property editor without coordinate-edit permission', async () => {
    await mount([], false);
    selectHouse();
    expect(screen.queryByText('Sửa thuộc tính khối nhà')).toBeNull();
  });
  it('removes a manual household link after an inline confirmation, but not a link kept by verified coordinates', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === HAMLET_URL
        ? Promise.resolve({
            data: { type: 'FeatureCollection', features: [{ ...house, properties: { ...house.properties, householdIds: ['1', '2'] } }] },
          })
        : originalGet(url, config),
    );
    const insideFootprint = {
      ...household,
      id: '2',
      code: 'HK-2',
      ownerName: 'Trần B',
      coordinates: [10.0002, 106.0008],
    } as HouseholdFacility;
    await mount([household, insideFootprint], true);
    selectHouse();

    expect(screen.queryByRole('button', { name: 'Gỡ liên kết hộ HK-2' })).toBeNull();
    expect(screen.getByText('Khớp theo tọa độ đã xác minh')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ liên kết hộ HK-1' }));
    expect(axios.put).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gỡ liên kết hộ HK-1' }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledOnce());
    expect((vi.mocked(axios.put).mock.calls[0][1] as FieldHouse).properties.householdIds).toEqual(['2']);
    expect(await screen.findByText('Đã gỡ liên kết hộ HK-1 khỏi công trình.')).toBeDefined();
  });
  it('keeps synthetic appearance out of household-link persistence', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === HAMLET_URL
        ? Promise.resolve({
            data: {
              type: 'FeatureCollection',
              features: [
                {
                  ...house,
                  properties: { ...house.properties, height: 12.8, wallColor: '#e2d9c8', roofColor: '#727d83', roofShape: 'flat' },
                },
              ],
            },
          })
        : originalGet(url, config),
    );
    await mount([household], true);
    // Effects are on by default: no click is needed to enable them.
    expect(await screen.findByRole('button', { name: 'Tắt hiệu ứng Three.js' })).toBeDefined();
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledOnce());
    selectHouse();
    fireEvent.change(screen.getByRole('combobox', { name: 'Chọn hộ dân để liên kết' }), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên kết hộ dân' }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledOnce());
    const payload = vi.mocked(axios.put).mock.calls[0][1] as FieldHouse;
    expect(payload.properties.height).toBe(12.8);
    expect(payload.properties).not.toHaveProperty('wallColor');
    expect(payload.properties).not.toHaveProperty('roofShape');
    expect(payload.properties.householdIds).toEqual(['1']);
  });
  it('opens with the Three.js effects already on and lets the user switch them off', async () => {
    await mount([], false);
    expect(screen.getByRole('button', { name: 'Tắt hiệu ứng Three.js' }).getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Tắt hiệu ứng Three.js' }));
    expect(screen.getByRole('button', { name: 'Hiệu ứng Three.js' }).getAttribute('aria-pressed')).toBe('false');
  });
  it('applies effects on the existing map, preserves selection and restores native rendering when disabled', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === HAMLET_URL
        ? Promise.resolve({
            data: {
              type: 'FeatureCollection',
              features: [
                {
                  ...house,
                  properties: { ...house.properties, height: 12.8, wallColor: '#e2d9c8', roofColor: '#727d83', roofShape: 'flat' },
                },
              ],
            },
          })
        : originalGet(url, config),
    );
    await mount([], false);
    // Effects are on by default: no click is needed to enable them.
    expect(await screen.findByRole('button', { name: 'Tắt hiệu ứng Three.js' })).toBeDefined();
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.setPaintProperty).toHaveBeenCalledWith('houses-3d', 'fill-extrusion-opacity', 0));
    const input = mocks.effectsAttach.mock.calls[0][1].collection.features[0];
    expect(input.properties.height).toBe(12.8);
    expect(input.properties.wallColor).toBe('#e2d9c8');
    const displayCalls = mocks.effectsDisplay.mock.calls.length;
    selectHouse();
    // Selection is a two-texel highlight; the per-building state list is not rebuilt for it.
    await waitFor(() => expect(mocks.effectsHighlights).toHaveBeenLastCalledWith([{ id: 'badiem-test', level: 1 }]));
    expect(mocks.effectsDisplay).toHaveBeenCalledTimes(displayCalls);
    expect(mocks.effectsDisplay).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'badiem-test', visible: true, tint: false })]);
    fireEvent.click(screen.getByRole('button', { name: 'Tắt hiệu ứng Three.js' }));
    await waitFor(() => expect(mocks.effectsDispose).toHaveBeenCalledOnce());
    expect(mocks.setPaintProperty).toHaveBeenLastCalledWith('houses-3d', 'fill-extrusion-opacity', 0.88);
    expect(axios.put).not.toHaveBeenCalled();
    expect(vi.mocked(axios.get).mock.calls.filter(([url]) => String(url) === HAMLET_URL)).toHaveLength(1);
  });

  it('applies Three.js undulating effects only to buildings inside managed territory and keeps outside buildings on houses-3d-outside', async () => {
    const insideHouse: FieldHouse = {
      ...house,
      id: 'inside-1',
      properties: { buildingId: 'inside-1', height: 6.4, estimated: true },
    };
    const outsideHouse: FieldHouse = {
      type: 'Feature',
      id: 'outside-1',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [106.5, 10.5],
            [106.501, 10.5],
            [106.501, 10.501],
            [106.5, 10.5],
          ],
        ],
      },
      properties: { buildingId: 'outside-1', height: 6.4, estimated: true },
    };
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories: [house.geometry] }
            : String(url) === HAMLET_URL
              ? { type: 'FeatureCollection', features: [insideHouse, outsideHouse] }
              : { type: 'FeatureCollection', features: [] },
      }),
    );
    render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('2 công trình');
    // Effects are on by default: no click is needed to enable them.
    expect(await screen.findByRole('button', { name: 'Tắt hiệu ứng Three.js' })).toBeDefined();
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    const passedFeatures = mocks.effectsAttach.mock.calls[0][1].collection.features as FieldHouse[];
    expect(passedFeatures).toHaveLength(1);
    expect(passedFeatures[0].properties.buildingId).toBe('inside-1');
    expect(passedFeatures[0].properties.levels).toBeGreaterThanOrEqual(1);
    expect(['flat', 'gable']).toContain(passedFeatures[0].properties.roofShape);
    await waitFor(() => expect(mocks.setLayoutProperty).toHaveBeenCalledWith('houses-3d-outside', 'visibility', 'visible'));
    expect(mocks.setFilter).toHaveBeenCalledWith('houses-3d-outside', expect.arrayContaining([['==', ['get', 'inThreeScope'], false]]));
  });

  it('disposes shared-context effects before destroying the host map', async () => {
    await mount([], false);
    // Effects are on by default: no click is needed to enable them.
    expect(await screen.findByRole('button', { name: 'Tắt hiệu ứng Three.js' })).toBeDefined();
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledOnce());
    cleanup();
    expect(mocks.effectsDispose).toHaveBeenCalled();
    expect(mocks.mapRemove).toHaveBeenCalledOnce();
    expect(mocks.effectsDispose.mock.invocationCallOrder[0]).toBeLessThan(mocks.mapRemove.mock.invocationCallOrder[0]);
  });

  it('keeps native buildings visible when effects cannot initialize', async () => {
    mocks.effectsAttach.mockImplementation(() => ({
      ready: Promise.reject(new Error('Worker failed')),
      setDisplayState: mocks.effectsDisplay,
      setFacadePhotos: mocks.effectsPhotos,
      dispose: mocks.effectsDispose,
    }));
    await mount([], false);
    // Effects are on by default: no click is needed to enable them.
    expect(await screen.findByRole('button', { name: 'Tắt hiệu ứng Three.js' })).toBeDefined();
    await screen.findByText('Không khởi tạo được hiệu ứng; bản đồ gốc vẫn hoạt động.');
    expect(mocks.effectsAttach).toHaveBeenCalledOnce();
    expect(mocks.setPaintProperty).not.toHaveBeenCalledWith('houses-3d', 'fill-extrusion-opacity', 0);
  });
  it('shows temporary points separately, toggles their layer, and never auto-links their coordinates', async () => {
    const temporary = {
      ...household,
      id: 'temp',
      coordinates: [10.0005, 106.0005],
      coordinatesEstimated: true,
      coordinateMethod: 'RANDOM_WITHIN_TC2',
    } as HouseholdFacility;
    const fallback = { ...temporary, id: 'fallback', coordinateMethod: undefined };
    const onSelect = vi.fn();
    render(<FieldHouseMap households={[temporary, fallback]} canAdd canLink onAdd={vi.fn()} onSelect={onSelect} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
    await waitFor(() =>
      expect(mocks.setTemporaryData).toHaveBeenLastCalledWith(
        expect.objectContaining({ features: [expect.objectContaining({ properties: expect.objectContaining({ id: 'temp' }) })] }),
      ),
    );
    expect(mocks.setHouseholdData).toHaveBeenLastCalledWith({ type: 'FeatureCollection', features: [] });
    expect(axios.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hộ dân — vị trí tạm' }));
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('temporary-households', 'visibility', 'none');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hộ dân — vị trí tạm' }));
    mocks.queryRenderedFeatures.mockReturnValue([{ layer: { id: 'temporary-households' }, properties: { id: 'temp' } }]);
    act(() => {
      mocks.handlers.get('click')?.({ point: {}, lngLat: { lng: 106.0005, lat: 10.0005 } });
    });
    expect(onSelect).toHaveBeenCalledWith(temporary);
  });

  it('does not expose temporary points outside assigned map territory', async () => {
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories: [house] }
            : { type: 'FeatureCollection', features: String(url).includes('/api/') ? [] : [house] },
      }),
    );
    const inside = {
      ...household,
      id: 'inside',
      coordinates: [10.00025, 106.0005],
      coordinatesEstimated: true,
      coordinateMethod: 'RANDOM_WITHIN_TC2',
    } as HouseholdFacility;
    const outside = { ...inside, id: 'outside', coordinates: [11, 107] } as HouseholdFacility;
    await mount([inside, outside], false);
    await waitFor(() =>
      expect(mocks.setTemporaryData).toHaveBeenLastCalledWith(
        expect.objectContaining({ features: [expect.objectContaining({ properties: expect.objectContaining({ id: 'inside' }) })] }),
      ),
    );
  });

  it('does not update missing sources while the map style is being recreated', async () => {
    const view = render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
    for (const source of ['houses', 'house-points', 'hamlets', 'assigned-territories', 'households', 'draft'])
      mocks.missingSources.add(source);
    expect(() => view.rerender(<FieldHouseMap households={[household]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />)).not.toThrow();
    mocks.missingSources.clear();
    view.rerender(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    expect(mocks.setData).toHaveBeenCalled();
  });

  it('ignores a delayed load callback from a removed map instance', async () => {
    const view = render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    const oldLoad = mocks.handlers.get('load');
    view.unmount();
    render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    mocks.addSource.mockClear();
    act(() => {
      oldLoad?.();
    });
    expect(mocks.addSource).not.toHaveBeenCalled();
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
    expect(mocks.addSource).toHaveBeenCalled();
  });

  it('explains a foreign household link separately from building geometry access', async () => {
    const restricted = {
      ...house,
      properties: { ...house.properties, canManage: false, accessReason: 'linked-household-outside-scope' },
    };
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories: [house] }
            : { type: 'FeatureCollection', features: String(url).endsWith('/boundaries') ? [] : [restricted] },
      }),
    );
    vi.mocked(axios.post).mockResolvedValue({ data: { allowed: true } });
    await mount([]);
    selectHouse();
    expect(await screen.findByText(/Công trình có liên kết hộ dân ngoài phạm vi hồ sơ được giao/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lưu liên kết hộ dân' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Di chuyển khối nhà' })).toBeNull();
  });

  it('enables two-finger 3D gestures and caps high-DPI touch rendering with layers initially collapsed', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    );
    vi.stubGlobal('devicePixelRatio', 3);
    await mount([]);
    expect(mocks.mapOptions).toHaveBeenCalledWith(
      expect.objectContaining({ touchZoomRotate: true, touchPitch: true, pixelRatio: 1.5, clickTolerance: 8 }),
    );
    expect(screen.getByText('Layer & bộ lọc').closest('details').open).toBe(false);
    expect(screen.getByText(/Một ngón: di chuyển/)).toBeTruthy();
  });

  it('keeps selected building zoom padding proportional to the mobile map height', async () => {
    await mount([]);
    const canvas = document.querySelector('.field-map-canvas');
    Object.defineProperties(canvas, { clientWidth: { value: 390 }, clientHeight: { value: 400 } });
    selectHouse();
    fireEvent.click(await screen.findByRole('button', { name: 'Zoom tới khối nhà' }));
    expect(mocks.fitBounds).toHaveBeenLastCalledWith(
      expect.any(Array),
      expect.objectContaining({ padding: { top: 48, bottom: 216, left: 20, right: 20 } }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByLabelText('Thông tin công trình')).toBeNull();
  });

  it('shows all hamlet outlines and highlights only assigned territory', async () => {
    const outlines = {
      type: 'FeatureCollection',
      features: [{ ...house, properties: { hamletId: 1, name: 'Bắc Lân', provisional: true } }],
    };
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/boundaries')
            ? outlines
            : String(url).endsWith('/access')
              ? { global: false, territories: [house] }
              : { type: 'FeatureCollection', features: String(url).includes('/api/') ? [] : [house] },
      }),
    );
    await mount([]);
    await waitFor(() => expect(mocks.setHamletData).toHaveBeenCalledWith(outlines));
    expect(mocks.setTerritoryData.mock.calls.at(-1)[0].features).toEqual([{ type: 'Feature', properties: {}, geometry: house.geometry }]);
    fireEvent.click(screen.getByLabelText('Ranh giới ấp / phạm vi được giao'));
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('hamlet-boundaries', 'visibility', 'none');
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('assigned-territories', 'visibility', 'none');
  });

  it('keeps all building shapes visible but hides household actions outside assigned hamlets', async () => {
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories: [] }
            : { type: 'FeatureCollection', features: String(url).includes('/api/') ? [] : [house] },
      }),
    );
    vi.mocked(axios.post).mockResolvedValue({ data: { allowed: false } });
    await mount();
    selectHouse();
    expect(await screen.findByText('Công trình · Chỉ xem hình khối')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zoom tới khối nhà' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Thêm hộ dân tại công trình' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Lưu liên kết hộ dân' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Di chuyển khối nhà' })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Vẽ khối nhà' })).toBeNull();
    expect(screen.queryByText(/Nguyễn A/)).toBeNull();
    expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features).toEqual([]);
    expect(mocks.setData.mock.calls.some(([data]) => data.features.some(feature => feature.properties?.buildingId === 'badiem-test'))).toBe(
      true,
    );
    expect(axios.put).not.toHaveBeenCalled();
    expect(axios.post).not.toHaveBeenCalledWith('/api/gis/field-buildings/auto-link', expect.anything());
  });
  it('enables household actions only after the backend confirms assigned geometry', async () => {
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories: [house.geometry] }
            : { type: 'FeatureCollection', features: String(url).includes('/api/') ? [] : [house] },
      }),
    );
    vi.mocked(axios.post).mockResolvedValue({ data: { allowed: true } });
    await mount();
    selectHouse();
    expect(await screen.findByRole('button', { name: 'Thêm hộ dân tại công trình' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Di chuyển khối nhà' })).toBeTruthy();
    expect(axios.post).toHaveBeenCalledWith('/api/gis/field-buildings/access/check', house.geometry, expect.any(Object));
  });
  it('materializes coordinate matches once and hides the point only after confirmation', async () => {
    const inferred = { ...household, coordinates: [10.0002, 106.0005] as [number, number] };
    await mount([inferred]);
    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features).toEqual([]));
    selectHouse();
    expect(await screen.findByText('1 hộ dân đã liên kết')).toBeTruthy();
    expect(axios.post).toHaveBeenCalledWith('/api/gis/field-buildings/auto-link', [
      expect.objectContaining({
        properties: expect.objectContaining({ householdIds: ['1'] }),
      }),
    ]);
    expect(axios.post).toHaveBeenCalledTimes(1);
  });
  it('keeps inferred matches visibly unsaved on API failure and retries explicitly', async () => {
    vi.mocked(axios.post).mockRejectedValueOnce(Error('offline'));
    await mount([{ ...household, coordinates: [10.0002, 106.0005] as [number, number] }]);
    await screen.findByText(/Chưa lưu được liên kết tự nhận diện/);
    selectHouse();
    expect(await screen.findByText('Chưa có liên kết hộ dân đã lưu')).toBeTruthy();
    expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Thử lưu lại' }));
    await screen.findByText('1 hộ dân đã liên kết');
    await waitFor(() => expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features).toEqual([]));
    expect(axios.post).toHaveBeenCalledTimes(2);
  });
  it('does not auto-write without coordinate permission', async () => {
    await mount([{ ...household, coordinates: [10.0002, 106.0005] as [number, number] }], false);
    selectHouse();
    expect(screen.getByText(/Cần quyền chỉnh sửa tọa độ/)).toBeTruthy();
    expect(axios.post).not.toHaveBeenCalled();
    expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features).toHaveLength(1);
  });
  it('switches basemap, representation and status filters', async () => {
    await mount();
    fireEvent.click(screen.getByLabelText('Ảnh vệ tinh'));
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('satellite', 'visibility', 'none');
    // The point copy of every building is built only when the Point view is first chosen.
    const pointLoads = () => mocks.setData.mock.calls.filter(([data]) => data.features[0]?.geometry.type === 'Point').length;
    expect(pointLoads()).toBe(0);
    fireEvent.change(screen.getByLabelText('Hiển thị công trình'), { target: { value: 'point' } });
    expect(pointLoads()).toBe(1);
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('house-points', 'visibility', 'visible');
    expect(mocks.setLayoutProperty).toHaveBeenCalledWith('houses-3d', 'visibility', 'none');
    fireEvent.change(screen.getByLabelText('Trạng thái hộ dân'), { target: { value: 'alert' } });
    expect(mocks.setFilter).toHaveBeenCalledWith('households', ['==', ['get', 'status'], 'alert']);
    // Buildings that do not match are greyed out, not filtered away, and the legend says so.
    expect(mocks.setFilter).toHaveBeenLastCalledWith('households', expect.anything());
    const buildingFilters = mocks.setFilter.mock.calls.filter(([id]) => id === 'houses-3d');
    expect(JSON.stringify(buildingFilters.at(-1))).not.toContain('alert');
    const colour = mocks.setPaintProperty.mock.calls.filter(([id, key]) => id === 'houses-3d' && key === 'fill-extrusion-color').at(-1)![2];
    expect(colour).toEqual(expect.arrayContaining([['!=', ['get', 'alert'], true], '#c3cad0']));
    expect(screen.getByText('Không khớp bộ lọc')).toBeDefined();
  });

  it('recolours buildings by the chosen theme and updates the legend without reloading features', async () => {
    await mount();
    // Under a loaded test run late source loads from mounting can still land; count only once they have settled.
    let loads = -1;
    await waitFor(() => {
      const settled = mocks.setData.mock.calls.length === loads;
      loads = mocks.setData.mock.calls.length;
      expect(settled).toBe(true);
    });
    fireEvent.change(screen.getByLabelText('Tô màu theo'), { target: { value: 'residents' } });
    const colour = mocks.setPaintProperty.mock.calls.filter(([id, key]) => id === 'houses-3d' && key === 'fill-extrusion-color').at(-1)![2];
    expect(JSON.stringify(colour)).toContain('residentBucket');
    expect(screen.getByRole('list', { name: 'Chú giải màu: Số nhân khẩu' })).toBeDefined();
    expect(screen.getByText('1–2 nhân khẩu')).toBeDefined();
    expect(mocks.setData.mock.calls.length).toBe(loads);
  });
  it('saves explicit household links and reports API failures without a success message', async () => {
    await mount();
    await waitFor(() => expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features.map(feature => feature.properties.id)).toEqual(['1']));
    selectHouse();
    const select = screen.getByLabelText('Chọn hộ dân để liên kết');
    fireEvent.change(select, { target: { value: '1' } });
    vi.mocked(axios.put).mockRejectedValueOnce(Error('API unavailable'));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên kết hộ dân' }));
    await screen.findByRole('alert');
    expect(screen.queryByText('Đã lưu liên kết hộ dân vào công trình.')).toBeNull();
    expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features.map(feature => feature.properties.id)).toEqual(['1']);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên kết hộ dân' }));
    await screen.findByText('Đã lưu liên kết hộ dân vào công trình.');
    await waitFor(() => expect(mocks.setHouseholdData.mock.calls.at(-1)[0].features).toEqual([]));
    expect(screen.getByRole('button', { name: /Nguyễn A · HK-1/ })).toBeTruthy();
    expect(axios.put).toHaveBeenLastCalledWith(
      '/api/gis/field-buildings/badiem-test',
      expect.objectContaining({ properties: expect.objectContaining({ householdIds: ['1'] }) }),
    );
  });
  it('draws and persists a closed polygon', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: '+ Vẽ khối nhà' }));
    for (const [lng, lat] of [
      [106, 10],
      [106.001, 10],
      [106.001, 10.001],
    ])
      act(() => {
        mocks.handlers.get('click')?.({ lngLat: { lng, lat } });
      });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu khối nhà' }));
    await screen.findByText('Đã lưu khối nhà vào cơ sở dữ liệu.');
    const saved = vi.mocked(axios.put).mock.calls[0][1] as FieldHouse;
    expect(saved.geometry.coordinates[0]).toEqual([
      [106, 10],
      [106.001, 10],
      [106.001, 10.001],
      [106, 10],
    ]);
    expect(saved.id).toMatch(/^custom-/);
  });
  it('summarises a drawn area without needing edit permission and leaves it with Escape', async () => {
    const inside = { ...household, id: '2', code: 'HK-2', coordinates: [10.0003, 106.0006], residentsCount: 4, status: 'alert' };
    await mount([household, inside as HouseholdFacility], false);
    fireEvent.click(screen.getByRole('button', { name: 'Khoanh vùng để thống kê hộ dân' }));
    for (const [lng, lat] of [
      [105.99, 9.99],
      [106.01, 9.99],
      [106.01, 10.01],
      [105.99, 10.01],
    ])
      act(() => {
        mocks.handlers.get('click')?.({ lngLat: { lng, lat } });
      });
    const panel = screen.getByRole('complementary', { name: 'Thống kê theo vùng' });
    expect(panel.querySelector('.field-area-stats')?.textContent).toBe('Công trình1Có hộ dân1Hộ dân1Nhân khẩu4');
    expect(panel.textContent).toContain('Cảnh báo: 1');
    expect(panel.textContent).toContain('HK-2');
    expect(panel.textContent).not.toContain('HK-1');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('complementary', { name: 'Thống kê theo vùng' })).toBeNull();
  });
  it('orbits and drops to street level around the selected building', async () => {
    await mount();
    selectHouse();
    fireEvent.click(screen.getByRole('button', { name: 'Xoay phải 45 độ' }));
    expect(mocks.easeTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ bearing: 75, center: [(106 + 106.001) / 2, (10 + 10.001) / 2] }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Nhìn ngang tầm phố' }));
    expect(mocks.easeTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ pitch: 75, zoom: 18.5, center: [(106 + 106.001) / 2, (10 + 10.001) / 2] }),
    );
  });

  it('colours buildings by management category from the category API', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === '/api/gis/household-categories'
        ? Promise.resolve({ data: { households: { '1': ['SUBJECT', 'PARTY'] }, counts: {}, subjectsVisible: true } })
        : originalGet(url, config),
    );
    await mount();
    fireEvent.change(screen.getByLabelText('Tô màu theo'), { target: { value: 'category' } });
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/gis/household-categories'));
    const colour = mocks.setPaintProperty.mock.calls.filter(([id, key]) => id === 'houses-3d' && key === 'fill-extrusion-color').at(-1)![2];
    expect(JSON.stringify(colour)).toContain('categoryBucket');
    expect(screen.getByRole('list', { name: 'Chú giải màu: Diện quản lý' })).toBeDefined();
    expect(screen.getByText('Nhà đối tượng')).toBeDefined();
    expect(screen.getByText('CB hưu trí, CCB')).toBeDefined();
  });

  it('names a business on its building label', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === HAMLET_URL
        ? Promise.resolve({
            data: { type: 'FeatureCollection', features: [{ ...house, properties: { ...house.properties, householdIds: ['1'] } }] },
          })
        : originalGet(url, config),
    );
    await mount([{ ...household, type: 'business', businessName: 'Tạp hóa Minh' }]);
    const labels = mocks.setData.mock.calls.map(([data]) => data.features).filter(features => features?.[0]?.properties?.label);
    expect(labels.some(features => features[0].properties.label === 'Tạp hóa Minh · 1')).toBe(true);
  });

  it('flies to typed coordinates, pins them and selects the building there', async () => {
    await mount();
    const input = screen.getByLabelText('Tìm nhanh hộ dân trên bản đồ 3D');
    fireEvent.change(input, { target: { value: '10.0004, 106.0005' } });
    expect(await screen.findByText('Đi tới tọa độ')).toBeDefined();
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(mocks.markerAt).toHaveBeenCalledWith([106.0005, 10.0004]));
    expect(mocks.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [106.0005, 10.0004], zoom: 19 }));
    expect(screen.queryByText(/Không có công trình đã lưu/)).toBeNull();
  });

  it('labels named buildings without households as landmarks', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === HAMLET_URL
        ? Promise.resolve({
            data: { type: 'FeatureCollection', features: [{ ...house, properties: { ...house.properties, name: 'Trụ sở Công an xã' } }] },
          })
        : originalGet(url, config),
    );
    await mount([]);
    // Landmark labels are written by an effect after the buildings load; under load that can land after mount returns.
    await waitFor(() => {
      const landmarks = mocks.setData.mock.calls.map(([data]) => data.features).filter(features => features[0]?.properties?.rank === 0);
      expect(landmarks.at(-1)).toEqual([expect.objectContaining({ properties: { label: 'Trụ sở Công an xã', rank: 0 } })]);
    });
  });

  it('previews and saves a new footprint location', async () => {
    await mount();
    selectHouse();
    fireEvent.click(screen.getByRole('button', { name: 'Di chuyển khối nhà' }));
    fireEvent.change(screen.getByLabelText('Vĩ độ'), { target: { value: '11' } });
    fireEvent.change(screen.getByLabelText('Kinh độ'), { target: { value: '107' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu vị trí khối nhà' }));
    await waitFor(() => expect(axios.put).toHaveBeenCalled());
    const saved = vi.mocked(axios.put).mock.calls[0][1] as FieldHouse;
    expect(saved.geometry.coordinates[0][0][0]).toBeGreaterThan(106.99);
    await screen.findByText('Đã lưu vị trí mới và giữ liên kết hộ dân.');
  });
});

describe('officer location and route to a building', () => {
  it('follows the officer, guides to the selected building and stops cleanly', async () => {
    let report: PositionCallback = () => undefined;
    const geolocation = {
      watchPosition: vi.fn((success: PositionCallback) => {
        report = success;
        return 7;
      }),
      clearWatch: vi.fn(),
    };
    vi.stubGlobal('navigator', { ...navigator, geolocation });
    const position = (lng: number, lat: number) =>
      act(() =>
        report({
          coords: { longitude: lng, latitude: lat, accuracy: 8, heading: null, speed: null },
          timestamp: Date.now(),
        } as unknown as GeolocationPosition),
      );
    render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} navigation />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');

    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    expect(geolocation.watchPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true }),
    );
    position(105.999, 9.999);
    expect(mocks.markerAt).toHaveBeenCalledWith([105.999, 9.999]);
    expect(mocks.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [105.999, 9.999] }));

    selectHouse();
    fireEvent.click(await screen.findByRole('button', { name: 'Đi tới khối nhà' }));
    expect(await screen.findByLabelText('Chỉ đường')).toBeDefined();
    // The test road network is empty, so the route is a straight line to the building.
    await screen.findByText('Đi theo hướng mũi tên tới đích');
    expect(vi.mocked(axios.get)).toHaveBeenCalledWith('/api/gis/roads');
    expect(screen.getByText(/^Còn/).textContent).toMatch(/m|km/);
    expect(screen.getByText('Dữ liệu đường © OpenStreetMap contributors')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc chỉ đường' }));
    expect(screen.queryByLabelText('Chỉ đường')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tắt vị trí của tôi' }));
    expect(geolocation.clearWatch).toHaveBeenCalledWith(7);
  });

  it('routes from a start chosen on the map without GPS, and lets the officer switch back to GPS', async () => {
    const geolocation = { watchPosition: vi.fn(() => 3), clearWatch: vi.fn() };
    vi.stubGlobal('navigator', { ...navigator, geolocation });
    render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} navigation />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
    selectHouse();
    fireEvent.click(await screen.findByRole('button', { name: 'Đi tới khối nhà' }));
    await screen.findByText('Đang chờ vị trí của bạn…');
    expect(screen.getByText('Vị trí của tôi (GPS)')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Đổi' }));
    expect(screen.getByLabelText('Tìm điểm xuất phát')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Chọn trên bản đồ' }));
    await screen.findByText('Chạm vào bản đồ tại điểm xuất phát.');
    // The picker's click handler is the latest one registered on the map.
    act(() => {
      mocks.handlers.get('click')?.({ point: {}, lngLat: { lng: 105.9995, lat: 9.9995 } });
    });
    expect(await screen.findByText(/^Điểm chọn trên bản đồ/)).toBeDefined();
    expect(await screen.findByText(/^Quãng đường/)).toBeDefined();
    expect(screen.getByText(/Lộ trình cố định/)).toBeDefined();
    // Collapsed, the card keeps only the next instruction and the distance left.
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn chỉ đường' }));
    expect(screen.queryByText(/Lộ trình cố định/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đổi' })).toBeNull();
    expect(screen.getByText(/ · \d/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng chỉ đường' }));
    expect(mocks.fitBounds).toHaveBeenCalled();
    // Following a chosen start needs no GPS.
    expect(geolocation.watchPosition).toHaveBeenCalledTimes(1);
    expect(geolocation.clearWatch).toHaveBeenCalledWith(3);

    fireEvent.click(screen.getByRole('button', { name: 'Đổi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dùng vị trí GPS' }));
    expect(await screen.findByText('Vị trí của tôi (GPS)')).toBeDefined();
    expect(geolocation.watchPosition).toHaveBeenCalledTimes(2);
  });

  it('offers no location or route controls on maps without navigation', async () => {
    await mount([house]);
    expect(screen.queryByRole('button', { name: 'Vị trí của tôi' })).toBeNull();
    selectHouse();
    await screen.findByRole('button', { name: 'Zoom tới khối nhà' });
    expect(screen.queryByRole('button', { name: 'Đi tới khối nhà' })).toBeNull();
  });
});

describe('compact toolbar and collapsed three banner', () => {
  const stubViewportMatchMedia = (width: number, coarse = false) => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => {
        const maxWidthMatch = query.match(/max-width:\s*([\d.]+)px/);
        const minWidthMatch = query.match(/min-width:\s*([\d.]+)px/);
        let matches = false;
        if (maxWidthMatch) matches = width <= Number(maxWidthMatch[1]);
        else if (minWidthMatch) matches = width >= Number(minWidthMatch[1]);
        else if (query.includes('pointer: coarse')) matches = coarse;
        return {
          matches,
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(),
        };
      }),
    );
  };

  it('groups secondary toolbar actions behind "Công cụ" menu on compact widths while keeping 2D/3D, locate, draw and layers directly accessible', async () => {
    stubViewportMatchMedia(820, true);
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const onToggleFullscreen = vi.fn();
    render(
      <FieldHouseMap
        households={[household]}
        canAdd
        canLink
        navigation
        onAdd={vi.fn()}
        onSelect={vi.fn()}
        onToggleFullscreen={onToggleFullscreen}
      />,
    );
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');

    // Online vector basemap must NEVER be fetched automatically on mount.
    expect(fetchSpy).not.toHaveBeenCalled();

    // Direct offline-safe actions on compact toolbar (< 1280px).
    const toggle2d3d = screen.getByRole('button', { name: '2D/3D' });
    expect(toggle2d3d).toBeDefined();
    expect(screen.getByRole('button', { name: 'Vị trí của tôi' })).toBeDefined();
    expect(screen.getByRole('button', { name: '+ Vẽ nhà' })).toBeDefined();
    const layersBtn = screen.getByRole('button', { name: 'Layer & bộ lọc' });
    expect(layersBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('Layer & bộ lọc').closest('details')?.open).toBe(false);

    // Toggle 2D/3D works directly.
    fireEvent.click(toggle2d3d);
    expect(mocks.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ pitch: 0, bearing: 0 }));

    // Secondary actions live inside the "Công cụ" ActionMenu, not directly on the toolbar.
    expect(screen.queryByRole('button', { name: 'Chụp ảnh PNG' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tắt hiệu ứng Three.js' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Toàn màn hình' })).toBeNull();

    const toolsTrigger = screen.getByRole('button', { name: 'Công cụ' });
    expect(toolsTrigger.getAttribute('aria-haspopup')).toBe('menu');
    fireEvent.click(toolsTrigger);

    expect(screen.getByRole('menuitem', { name: 'Chụp ảnh PNG' })).toBeDefined();
    expect(screen.getByRole('menuitem', { name: 'Tắt hiệu ứng Three.js' })).toBeDefined();
    const fullscreenItem = screen.getByRole('menuitem', { name: 'Toàn màn hình' });
    fireEvent.click(fullscreenItem);
    expect(onToggleFullscreen).toHaveBeenCalledTimes(1);

    // Toggling Three.js through the menu calls the real handler.
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    fireEvent.click(toolsTrigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Tắt hiệu ứng Three.js' }));
    await waitFor(() => expect(mocks.effectsDispose).toHaveBeenCalled());
    fireEvent.click(toolsTrigger);
    expect(screen.getByRole('menuitem', { name: 'Hiệu ứng Three.js' })).toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps commune-level hamlet scope selector accessible when three-banner is collapsed', async () => {
    const hamlets = {
      type: 'FeatureCollection',
      features: [
        { ...house, properties: { hamletId: 10, name: 'Ấp Trung Chánh 2' } },
        { ...house, properties: { hamletId: 11, name: 'Ấp Bắc Lân' } },
      ],
    };
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/boundaries')
            ? hamlets
            : String(url).endsWith('/access')
              ? { global: true, territories: [] }
              : { type: 'FeatureCollection', features: String(url).includes('/api/') ? [] : [house] },
      }),
    );

    for (const width of [1440, 820, 700, 390]) {
      stubViewportMatchMedia(width, width < 1024);
      const { container } = render(<FieldHouseMap households={[]} canAdd canLink communeOverview onAdd={vi.fn()} onSelect={vi.fn()} />);
      act(() => {
        mocks.handlers.get('load')?.();
      });
      await showViewport('1 công trình');

      expect(container.querySelector('.field-three-banner')).toBeNull();
      // Phones keep the header to one row: the scope picker sits at the top of the "Lớp" sheet/panel instead.
      const header = container.querySelector('header') as HTMLElement;
      if (width < 768) {
        expect(within(header).queryByLabelText('Phạm vi ấp áp dụng Three.js')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Lớp' }));
      } else {
        expect(within(header).getByLabelText('Phạm vi ấp áp dụng Three.js')).toBeDefined();
      }
      const scopeSelect = screen.getByLabelText('Phạm vi ấp áp dụng Three.js') as HTMLSelectElement;
      expect(scopeSelect.value).toBe('10');
      fireEvent.change(scopeSelect, { target: { value: '11' } });
      expect(scopeSelect.value).toBe('11');
      fireEvent.change(scopeSelect, { target: { value: 'ALL' } });
      expect(scopeSelect.value).toBe('ALL');
      cleanup();
    }
  });

  const temporaryHousehold = {
    ...household,
    id: 'temp',
    coordinates: [10.0005, 106.0005],
    coordinatesEstimated: true,
    coordinateMethod: 'RANDOM_WITHIN_TC2',
  } as HouseholdFacility;
  async function mountAt(width: number) {
    stubViewportMatchMedia(width, width < 1024);
    const onSelect = vi.fn();
    const onToggleFullscreen = vi.fn();
    render(
      <FieldHouseMap
        households={[temporaryHousehold]}
        canAdd
        canLink
        navigation
        onAdd={vi.fn()}
        onSelect={onSelect}
        onToggleFullscreen={onToggleFullscreen}
      />,
    );
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
    return { onSelect, onToggleFullscreen };
  }

  it('keeps one five-button toolbar on phones and moves every other tool into "Công cụ khác"', async () => {
    const { onToggleFullscreen } = await mountAt(375);
    const toolbar = screen.getByRole('toolbar', { name: 'Điều khiển bản đồ 3D' });
    const names = within(toolbar)
      .getAllByRole('button')
      .map(button => button.getAttribute('aria-label') ?? button.textContent?.trim());
    expect(names).toEqual(['2D/3D', 'Vị trí của tôi', 'Tìm', 'Lớp', 'Công cụ khác']);
    expect(within(toolbar).queryByRole('button', { name: '+ Vẽ nhà' })).toBeNull();

    const more = within(toolbar).getByRole('button', { name: 'Công cụ khác' });
    fireEvent.click(more);
    const menu = screen.getByRole('menu', { name: 'Công cụ khác' });
    for (const item of ['Đặt lại góc nhìn', 'Toàn cảnh', 'Tầm phố', 'Vẽ khối nhà', 'Khoanh vùng', 'Chụp ảnh PNG', 'Tắt hiệu ứng Three.js'])
      expect(within(menu).getByRole('menuitem', { name: item })).toBeDefined();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Toàn màn hình' }));
    expect(onToggleFullscreen).toHaveBeenCalledTimes(1);

    fireEvent.click(more);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Vẽ khối nhà' }));
    expect(await screen.findByText('Vẽ khối nhà Polygon')).toBeDefined();
  });

  it('hides the search field on phones until "Tìm" opens it, then focuses it', async () => {
    await mountAt(375);
    expect(screen.queryByRole('combobox', { name: 'Tìm nhanh hộ dân trên bản đồ 3D' })).toBeNull();
    const find = screen.getByRole('button', { name: 'Tìm' });
    expect(find.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(find);
    expect(find.getAttribute('aria-expanded')).toBe('true');
    const input = screen.getByRole('combobox', { name: 'Tìm nhanh hộ dân trên bản đồ 3D' });
    await waitFor(() => expect(document.activeElement).toBe(input));
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('combobox', { name: 'Tìm nhanh hộ dân trên bản đồ 3D' })).toBeNull();
    expect(document.activeElement).toBe(find);
  });

  it('folds the temporary-point warning into a numbered chip that opens the household list on phones', async () => {
    const { onSelect } = await mountAt(375);
    expect(screen.queryByText(/hộ\/nhóm địa chỉ · Điểm cam/)).toBeNull();
    const chip = screen.getByRole('button', { name: '1 hộ chưa khớp khối nhà' });
    expect(chip.textContent).toContain('1');
    expect(chip.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(chip);
    const dialog = screen.getByRole('dialog', { name: 'Hộ chưa khớp khối nhà' });
    expect(within(dialog).getByText(/Điểm cam là vị trí tạm/)).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: /Nguyễn A/ }));
    expect(screen.queryByRole('dialog', { name: 'Hộ chưa khớp khối nhà' })).toBeNull();
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(temporaryHousehold));
  });

  it('keeps the current compact toolbar, search field and warning line from 768 px up', async () => {
    await mountAt(768);
    const toolbar = screen.getByRole('toolbar', { name: 'Điều khiển bản đồ 3D' });
    expect(within(toolbar).getByRole('button', { name: '+ Vẽ nhà' })).toBeDefined();
    expect(within(toolbar).getByRole('button', { name: 'Layer & bộ lọc' })).toBeDefined();
    expect(within(toolbar).getByRole('button', { name: 'Công cụ' })).toBeDefined();
    expect(within(toolbar).queryByRole('button', { name: 'Tìm' })).toBeNull();
    expect(within(toolbar).queryByRole('button', { name: 'Công cụ khác' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Tìm nhanh hộ dân trên bản đồ 3D' })).toBeDefined();
    expect(screen.getByText(/1 hộ\/nhóm địa chỉ · Điểm cam/)).toBeDefined();
    expect(screen.queryByRole('button', { name: '1 hộ chưa khớp khối nhà' })).toBeNull();
  });

  it('lists only the first 50 unmatched households and filters the rest by name or address', async () => {
    const many = Array.from(
      { length: 60 },
      (_, i) => ({ ...temporaryHousehold, id: `temp-${i}`, ownerName: `Chủ hộ ${i}`, code: `HK-T${i}` }) as HouseholdFacility,
    );
    stubViewportMatchMedia(375, true);
    render(<FieldHouseMap households={many} canAdd canLink navigation onAdd={vi.fn()} onSelect={vi.fn()} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
    fireEvent.click(screen.getByRole('button', { name: '60 hộ chưa khớp khối nhà' }));
    const dialog = screen.getByRole('dialog', { name: 'Hộ chưa khớp khối nhà' });
    const list = dialog.querySelector('.field-temporary-list') as HTMLElement;
    expect(within(list).getAllByRole('button')).toHaveLength(50);
    expect(within(dialog).getByText('Còn 10 hộ, nhập để lọc')).toBeDefined();
    fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Lọc theo tên chủ hộ, địa chỉ' }), {
      target: { value: 'Chủ hộ 59' },
    });
    await waitFor(() =>
      expect(
        within(list)
          .getAllByRole('button')
          .map(b => b.textContent),
      ).toEqual([expect.stringContaining('Chủ hộ 59')]),
    );
    expect(within(dialog).queryByText(/Còn \d+ hộ/)).toBeNull();
  });

  it('closes the unmatched list when the warning goes away and keeps loading visible on phones', async () => {
    stubViewportMatchMedia(375, true);
    const view = render(<FieldHouseMap households={[temporaryHousehold]} canAdd canLink navigation onAdd={vi.fn()} onSelect={vi.fn()} />);
    expect(screen.getByText('Đang tải…', { selector: '.field-phone-loading' })).toBeDefined();
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');
    expect(screen.queryByText('Đang tải…', { selector: '.field-phone-loading' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '1 hộ chưa khớp khối nhà' }));
    expect(screen.getByRole('dialog', { name: 'Hộ chưa khớp khối nhà' })).toBeDefined();
    // The last temporary household gets linked: the chip and its open list go away, and stay closed when one returns.
    view.rerender(<FieldHouseMap households={[]} canAdd canLink navigation onAdd={vi.fn()} onSelect={vi.fn()} />);
    expect(screen.queryByRole('button', { name: '1 hộ chưa khớp khối nhà' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Hộ chưa khớp khối nhà' })).toBeNull();
    view.rerender(<FieldHouseMap households={[temporaryHousehold]} canAdd canLink navigation onAdd={vi.fn()} onSelect={vi.fn()} />);
    expect(screen.queryByRole('dialog', { name: 'Hộ chưa khớp khối nhà' })).toBeNull();
    expect(screen.getByRole('button', { name: '1 hộ chưa khớp khối nhà' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('gives the phone toolbar and warning chip 44 px touch targets', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'FieldHouseMap.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width: 767\.98px\)[\s\S]*?\.field-map-actions--phone[^{]*\{[^}]*flex-wrap:\s*nowrap/);
    expect(css).toMatch(/\.field-temporary-chip\s*\{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.field-temporary-chip\s*\{[^}]*background:\s*var\(--gis-warning/);
    expect(css).toMatch(/\.field-map-actions--phone[^{]*\.ui-menu-chevron\s*\{[^}]*display:\s*none/);
  });

  it('opens "Layer & bộ lọc" as a ResponsiveDialog sheet on phone widths without auto-fetching online basemap', async () => {
    stubViewportMatchMedia(390, true);
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await showViewport('1 công trình');

    const layersBtn = screen.getByRole('button', { name: 'Lớp' });
    expect(layersBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog', { name: 'Layer & bộ lọc' })).toBeNull();

    fireEvent.click(layersBtn);
    const dialog = screen.getByRole('dialog', { name: 'Layer & bộ lọc' });
    expect(dialog.className).toContain('ui-dialog');
    expect(screen.getByRole('checkbox', { name: 'Ảnh vệ tinh' })).toBeDefined();
    expect(screen.getByRole('checkbox', { name: 'Bản đồ đường phố (trên vệ tinh)' })).toBeDefined();
    expect(screen.getByRole('checkbox', { name: 'Đường phố nền tối (cần Internet)' })).toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Layer & bộ lọc' })).toBeNull();
  });

  it('enforces right-aligned scrollable Công cụ popover, 44px layer checkbox touch rows, and portaled legend border fallback', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'FieldHouseMap.css'), 'utf8');
    expect(css).toMatch(/\.field-house-map\s+\.field-tools-menu\s*\{[^}]*margin-left:\s*auto/);
    expect(css).toMatch(/\.field-house-map\s+\.field-tools-menu\s+\.ui-menu-popover\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/\.field-house-map\s+\.field-tools-menu\s+\.ui-menu-popover\s*\{[^}]*max-width:/);
    expect(css).toMatch(/@media \(max-width: 1024px\)[\s\S]*?\.field-layer-check[\s\S]*?min-height:\s*44px/);
    expect(css).toMatch(/@media \(pointer: coarse\)[\s\S]*?\.field-layer-check[\s\S]*?min-height:\s*44px/);
    expect(css).toMatch(/\.field-legend\s*\{[^}]*border:\s*1px solid var\(--field-border,\s*var\(--gis-border,\s*#cbd2d9\)\)/);
  });

  it('avoids duplicate mobile bottom padding and keeps phone header compact so 3D canvas maximizes height', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'FieldHouseMap.css'), 'utf8');
    expect(css).not.toMatch(/\.field-house-map\s*\{[^}]*padding-bottom:\s*calc\(54px/);
    expect(css).toMatch(/@media \(max-width: 639\.98px\)[\s\S]*?\.field-header-brand\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/@media \(max-width: 639\.98px\)[\s\S]*?\.field-house-map > header\s*\{[^}]*padding:\s*4px 6px/);
  });
});

describe('selected building height and its source', () => {
  function serveHouse(properties: Partial<FieldHouse['properties']>) {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === HAMLET_URL
        ? Promise.resolve({
            data: { type: 'FeatureCollection', features: [{ ...house, properties: { ...house.properties, ...properties } }] },
          })
        : originalGet(url, config),
    );
  }

  it('rounds the height, names its source and leads with the building, not its id', async () => {
    serveHouse({ height: 9.600000000000001, levels: 3, estimated: true, heightSource: 'google-2.5d-2023' });
    await mount([], true);
    selectHouse();
    expect(screen.getByText(/Chiều cao: 9,6 m · 3 tầng/)).toBeDefined();
    expect(screen.queryByText(/9\.600000000000001/)).toBeNull();
    expect(screen.queryByText(/giả lập/)).toBeNull();
    expect(screen.getByText('Ước tính từ vệ tinh (Google, 2023)')).toBeDefined();
    expect(screen.getByText('Khối nhà chưa liên kết hộ')).toBeDefined();
    expect(screen.getByText('badiem-test').className).toContain('field-id');
  });

  it('leads with the first linked household address, then the building name', async () => {
    serveHouse({ householdIds: ['1'], name: 'Chợ Bà Điểm' });
    await mount([{ ...household, coordinates: [10.0002, 106.0008] } as HouseholdFacility], true);
    selectHouse();
    expect(screen.getByText('1 Đường A', { selector: '.field-meta-title' })).toBeDefined();
    expect(screen.getByText('Chưa có số liệu')).toBeDefined();
  });

  it('says a masked building has linked households without naming them', async () => {
    const restricted = {
      ...house,
      // The API masks links the viewer may not see, so the list arrives empty.
      properties: { ...house.properties, householdIds: [], canManage: false, accessReason: 'linked-household-outside-scope' },
    };
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories: [house] }
            : { type: 'FeatureCollection', features: String(url).endsWith('/boundaries') ? [] : [restricted] },
      }),
    );
    vi.mocked(axios.post).mockResolvedValue({ data: { allowed: true } });
    await mount([]);
    selectHouse();
    expect(await screen.findByText('Khối nhà có hộ liên kết')).toBeDefined();
    expect(screen.queryByText('Khối nhà chưa liên kết hộ')).toBeNull();
  });

  it('names a building outside the managed territory without revealing its links', async () => {
    const outside = {
      ...house,
      properties: { ...house.properties, name: 'Nhà riêng', householdIds: [], canManage: false, accessReason: 'outside-territory' },
    };
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: false, territories: [] }
            : { type: 'FeatureCollection', features: String(url).endsWith('/boundaries') ? [] : [outside] },
      }),
    );
    vi.mocked(axios.post).mockResolvedValue({ data: { allowed: false } });
    await mount([]);
    selectHouse();
    expect(await screen.findByText('Khối nhà ngoài phạm vi quản lý')).toBeDefined();
    expect(screen.queryByText('Khối nhà chưa liên kết hộ')).toBeNull();
  });

  it('credits Google Open Buildings for heights in the map attribution', async () => {
    await mount([], false);
    const attribution = 'Chiều cao: Google Open Buildings 2.5D (CC BY 4.0)';
    expect(mocks.addSource).toHaveBeenCalledWith('houses', expect.objectContaining({ attribution }));
    expect(mocks.addSource).toHaveBeenCalledWith('house-points', expect.objectContaining({ attribution }));
  });

  it('confirms the floor count as a manual height through the permission-checked endpoint', async () => {
    serveHouse({ height: 9.600000000000001, estimated: true, heightSource: 'google-2.5d-2023' });
    await mount([], true);
    selectHouse();
    expect(screen.getByRole('group', { name: 'Xác nhận số tầng' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledOnce());
    const [url, payload] = vi.mocked(axios.put).mock.calls[0];
    expect(url).toBe('/api/gis/field-buildings/badiem-test');
    expect((payload as FieldHouse).properties).toMatchObject({
      floors: 4,
      levels: 4,
      height: 14,
      heightSource: 'manual',
      estimated: false,
    });
    expect(await screen.findByText('Cán bộ đã xác minh')).toBeDefined();
    expect(screen.getByText(/Chiều cao: 14 m · 4 tầng/)).toBeDefined();
  });

  it('never resends a manual source with an estimated height after the editor un-confirms a count', async () => {
    serveHouse({ height: 9.6, levels: 3, estimated: true, heightSource: 'google-2.5d-2023', heightConfidence: 0.8 });
    await mount([household], true);
    selectHouse();
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    await screen.findByText('Cán bộ đã xác minh');
    fireEvent.click(screen.getByText('Sửa thuộc tính khối nhà'));
    fireEvent.click(screen.getByLabelText('Chiều cao ước lượng'));
    fireEvent.submit(screen.getByText('Lưu thuộc tính khối nhà').closest('form')!);
    await screen.findByText('Đã lưu thuộc tính khối nhà.');
    expect(screen.queryByText('Cán bộ đã xác minh')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Chọn hộ dân để liên kết' }), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên kết hộ dân' }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledTimes(3));
    const payload = vi.mocked(axios.put).mock.calls[2][1] as FieldHouse;
    expect(payload.properties.householdIds).toEqual(['1']);
    expect(payload.properties.estimated).toBe(true);
    expect(payload.properties).not.toHaveProperty('heightSource');
    expect(payload.properties).not.toHaveProperty('levels');
  });

  it('labels an officer-entered height as verified even without a height source', async () => {
    const base = { ...house, properties: { ...house.properties, height: 9.6, levels: 3, heightSource: 'google-2.5d-2023' } };
    const saved = { ...house, properties: { ...house.properties, height: 14, floors: 4, estimated: false, appearanceSource: 'manual' } };
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: isIndex(url)
          ? TEST_INDEX
          : String(url).endsWith('/access')
            ? { global: true, territories: [] }
            : {
                type: 'FeatureCollection',
                features: String(url).endsWith('/field-buildings') ? [saved] : String(url).includes('/api/') ? [] : [base],
              },
      }),
    );
    await mount([], true);
    selectHouse();
    expect(screen.getByText('Cán bộ đã xác minh')).toBeDefined();
    expect(screen.queryByText('Ước tính từ vệ tinh (Google, 2023)')).toBeNull();
  });

  it('hides the floor confirmation without coordinate-edit permission', async () => {
    serveHouse({ heightSource: 'google-2.5d-2023' });
    await mount([], false);
    selectHouse();
    expect(screen.getByText('Ước tính từ vệ tinh (Google, 2023)')).toBeDefined();
    expect(screen.queryByText('Xác nhận số tầng')).toBeNull();
  });

  it('colours buildings by height source through the shared display state', async () => {
    serveHouse({ heightSource: 'google-2.5d-2023' });
    await mount([], false);
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Tô màu theo'), { target: { value: 'heightSource' } });
    await waitFor(() =>
      expect(mocks.effectsDisplay).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'badiem-test', color: '#38bdf8' })]),
    );
    expect(screen.getByRole('list', { name: 'Chú giải màu: Nguồn chiều cao' })).toBeDefined();
    expect(screen.getByText('Ước tính vệ tinh')).toBeDefined();
    const colour = mocks.setPaintProperty.mock.calls.filter(([id, key]) => id === 'houses-3d' && key === 'fill-extrusion-color').at(-1)![2];
    expect(JSON.stringify(colour)).toContain('heightSource');
  });

  it('refetches facade photos after a photo change, ignores a slower older answer and reloads the changed photo', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    let answerFirst!: (value: unknown) => void;
    let calls = 0;
    vi.mocked(axios.get).mockImplementation((url, config) => {
      if (String(url) !== '/api/gis/field-buildings/facade-photos') return originalGet(url, config);
      calls++;
      if (calls === 1) return new Promise(resolve => (answerFirst = resolve)) as never;
      return Promise.resolve({ data: [{ buildingId: 'badiem-test', photoId: 'p2', variant: 'rectified' }] });
    });
    await mount([], false);
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(calls).toBe(1));
    selectHouse();
    fireEvent.click(await screen.findByRole('button', { name: 'Ảnh tòa nhà đã đổi' }));
    await waitFor(() =>
      expect(mocks.effectsPhotos.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({ url: expect.stringMatching(/\/photos\/p2\/content\?variant=rectified&v=\d+$/) }),
      ]),
    );
    expect(mocks.effectsPhotos.mock.lastCall?.[1]).toEqual({ retryFailed: true });
    await act(async () => answerFirst({ data: [{ buildingId: 'badiem-test', photoId: 'old', variant: 'thumb' }] }));
    expect(mocks.effectsPhotos.mock.lastCall?.[0]).toEqual([expect.objectContaining({ url: expect.stringContaining('/photos/p2/') })]);
  });

  it('shows photo controls only to users who may edit the building', async () => {
    await mount([], false);
    selectHouse();
    expect((await screen.findByRole('button', { name: 'Ảnh tòa nhà đã đổi' })).getAttribute('data-can-manage')).toBe('false');
    cleanup();
    await mount([], true);
    selectHouse();
    expect((await screen.findByRole('button', { name: 'Ảnh tòa nhà đã đổi' })).getAttribute('data-can-manage')).toBe('true');
  });

  it('takes the fallback photo height and roof from the Three.js copy of the building, and retries failed photos only for a new list', async () => {
    serveHouse({ estimated: true });
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === '/api/gis/field-buildings/facade-photos'
        ? Promise.resolve({ data: [{ buildingId: 'badiem-test', photoId: 'p1', variant: 'thumb' }] })
        : originalGet(url, config),
    );
    await mount([], false);
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    const drawn = enrichHouseForThree({ ...house, properties: { ...house.properties, estimated: true } });
    expect(drawn.properties.height).not.toBe(7);
    await waitFor(() =>
      expect(mocks.effectsPhotos.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({ height: drawn.properties.height, roofShape: drawn.properties.roofShape }),
      ]),
    );
    // A status filter change re-sends nothing new from the server: no retry.
    fireEvent.change(screen.getByLabelText('Tô màu theo'), { target: { value: 'heightSource' } });
    const calls = mocks.effectsPhotos.mock.calls.length;
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    for (const call of mocks.effectsPhotos.mock.calls.slice(calls)) expect(call[1]).toEqual({ retryFailed: false });
  });

  it('passes no facade photo for a building outside the Three.js scope', async () => {
    serveHouse({ canManage: false });
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === '/api/gis/field-buildings/facade-photos'
        ? Promise.resolve({ data: [{ buildingId: 'badiem-test', photoId: 'p1', variant: 'thumb' }] })
        : originalGet(url, config),
    );
    await mount([], false);
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    for (const [list] of mocks.effectsPhotos.mock.calls) expect(list).toEqual([]);
  });

  it('hands the facade photos to the Three.js layer by layer id, with the footprint for the fallback edge', async () => {
    const originalGet = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url) === '/api/gis/field-buildings/facade-photos'
        ? Promise.resolve({ data: [{ buildingId: 'badiem-test', photoId: 'p1', variant: 'rectified' }] })
        : originalGet(url, config),
    );
    await mount([], false);
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(mocks.effectsPhotos.mock.lastCall?.[0]).toEqual([
        expect.objectContaining({
          buildingId: 'badiem-test',
          url: '/api/gis/field-buildings/badiem-test/photos/p1/content?variant=rectified',
          variant: 'rectified',
          footprint: house.geometry.type === 'Polygon' ? house.geometry.coordinates[0] : undefined,
          height: 7,
        }),
      ]),
    );
  });
});

describe('first Three.js build and the road lines', () => {
  it('waits up to 1500 ms for the roads before the first build, then rebuilds once when they arrive', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const originalGet = vi.mocked(axios.get).getMockImplementation()!;
      let answerRoads!: (value: unknown) => void;
      vi.mocked(axios.get).mockImplementation((url, config) =>
        String(url) === '/api/gis/roads' ? (new Promise(resolve => (answerRoads = resolve)) as never) : originalGet(url, config),
      );
      await mount([], false);
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(mocks.effectsAttach).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(1200);
      });
      await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
      expect(mocks.effectsAttach.mock.calls[0][1].roads).toBeNull();
      const roads = { type: 'FeatureCollection', features: [] };
      await act(async () => {
        answerRoads({ data: roads });
      });
      await act(async () => {
        vi.advanceTimersByTime(700);
      });
      await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(2));
      expect(mocks.effectsAttach.mock.calls[1][1].roads).toBe(roads);
    } finally {
      vi.useRealTimers();
    }
  });

  it('builds once, with the roads, when they arrive within the wait', async () => {
    await mount([], false);
    await waitFor(() => expect(mocks.effectsAttach).toHaveBeenCalledTimes(1));
    expect(mocks.effectsAttach.mock.calls[0][1].roads).toEqual({ type: 'FeatureCollection', features: [] });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 800));
    });
    expect(mocks.effectsAttach).toHaveBeenCalledTimes(1);
  });
});

describe('buildings loaded per hamlet', () => {
  const collection = (features: FieldHouse[]) => ({ type: 'FeatureCollection', features });
  function serve(access: unknown, files: Record<string, () => Promise<unknown>> = {}, saved: FieldHouse[] = []) {
    vi.mocked(axios.get).mockImplementation(url => {
      const key = String(url);
      if (files[key]) return files[key]().then(data => ({ data }));
      return Promise.resolve({
        data: isIndex(key)
          ? TEST_INDEX
          : key.endsWith('/access')
            ? access
            : key.endsWith('/field-buildings')
              ? collection(saved)
              : key.includes('/api/')
                ? collection([])
                : collection([house]),
      });
    });
  }
  const fetched = () => vi.mocked(axios.get).mock.calls.map(([url]) => String(url));
  const renderMap = () => {
    render(<FieldHouseMap households={[]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
  };

  it('loads only the hamlets of a hamlet-level user before the loading notice goes away, never the commune file', async () => {
    let release: (data: unknown) => void = () => undefined;
    serve({ global: false, territories: [house.geometry], hamletIds: [1] }, { [HAMLET_URL]: () => new Promise(r => (release = r)) });
    renderMap();
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    expect(screen.getByText('Đang tải công trình…')).toBeDefined();
    act(() => release(collection([house])));
    expect(await screen.findByText('1 công trình')).toBeDefined();
    expect(fetched()).not.toContain(OTHER_HAMLET_URL);
    expect(fetched().some(url => url.includes('badiem-houses'))).toBe(false);
  });

  it('ends loading for a commune-wide user without hamlets and loads hamlets only when the viewport moves', async () => {
    serve({ global: true, territories: [], hamletIds: [] });
    renderMap();
    expect(await screen.findByText('0 công trình')).toBeDefined();
    await new Promise(resolve => setTimeout(resolve, 350));
    expect(fetched().filter(url => url.startsWith('/content/data/houses/') && !isIndex(url))).toEqual([]);
    act(() => {
      mocks.handlers.get('moveend')?.();
    });
    expect(await screen.findByText('1 công trình')).toBeDefined();
    expect(fetched()).toContain(HAMLET_URL);
    expect(fetched()).not.toContain(OTHER_HAMLET_URL);
    expect(fetched().some(url => url.includes('badiem-houses'))).toBe(false);
  });

  it('keeps one building per id and the officer-verified height when its hamlet arrives after the saved record', async () => {
    const base = { ...house, properties: { ...house.properties, height: 9.6, levels: 3, heightSource: 'google-2.5d-2023' } };
    const saved = { ...house, properties: { ...house.properties, height: 14, levels: 4, heightSource: 'manual' } } as FieldHouse;
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => Promise.resolve(collection([base])) }, [saved]);
    renderMap();
    // The saved record is on the map before any hamlet file arrives.
    expect(await screen.findByText('1 công trình')).toBeDefined();
    act(() => {
      mocks.handlers.get('moveend')?.();
    });
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(screen.getByText('1 công trình')).toBeDefined();
    const lastHouses = mocks.setData.mock.calls
      .map(([data]) => data.features as FieldHouse[])
      .filter(features => features.some(feature => feature.properties?.buildingId === 'badiem-test' && 'height' in feature.properties))
      .at(-1)!;
    expect(lastHouses.filter(feature => feature.properties.buildingId === 'badiem-test')).toHaveLength(1);
    selectHouse();
    expect(screen.getByText('Cán bộ đã xác minh')).toBeDefined();
  });

  it('loads the hamlet under typed coordinates before selecting the building there', async () => {
    let release: (data: unknown) => void = () => undefined;
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => new Promise(r => (release = r)) });
    renderMap();
    expect(await screen.findByText('0 công trình')).toBeDefined();
    const input = screen.getByLabelText('Tìm nhanh hộ dân trên bản đồ 3D');
    fireEvent.change(input, { target: { value: '10.0004, 106.0005' } });
    await screen.findByText('Đi tới tọa độ');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    expect(screen.queryByRole('button', { name: 'Zoom tới khối nhà' })).toBeNull();
    act(() => release(collection([house])));
    expect(await screen.findByRole('button', { name: 'Zoom tới khối nhà' })).toBeDefined();
    expect(mocks.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [106.0005, 10.0004] }));
    expect(screen.queryByText(/Không có công trình đã lưu/)).toBeNull();
  });

  it('says the area could not be loaded when the hamlet under typed coordinates fails', async () => {
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => Promise.reject(Error('offline')) });
    renderMap();
    expect(await screen.findByText('0 công trình')).toBeDefined();
    const input = screen.getByLabelText('Tìm nhanh hộ dân trên bản đồ 3D');
    fireEvent.change(input, { target: { value: '10.0004, 106.0005' } });
    await screen.findByText('Đi tới tọa độ');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByText('Chưa tải được khối nhà khu vực này. Kiểm tra kết nối rồi thử lại.')).toBeDefined();
  });

  it('loads the hamlet of a searched household before jumping to its building', async () => {
    let release: (data: unknown) => void = () => undefined;
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => new Promise(r => (release = r)) });
    const onSelect = vi.fn();
    const inside = { ...household, coordinates: [10.0002, 106.0005] as [number, number] };
    render(<FieldHouseMap households={[inside]} canAdd canLink={false} onAdd={vi.fn()} onSelect={onSelect} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    expect(await screen.findByText('0 công trình')).toBeDefined();
    const input = screen.getByLabelText('Tìm nhanh hộ dân trên bản đồ 3D');
    fireEvent.change(input, { target: { value: 'Nguyễn A' } });
    await screen.findByRole('option', { name: /Nguyễn A/ });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    act(() => release(collection([house])));
    expect(await screen.findByRole('button', { name: 'Zoom tới khối nhà' })).toBeDefined();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('counts temporary household points without tying them to loaded hamlets', async () => {
    const temporary = {
      ...household,
      id: 'temp',
      coordinates: [10.0005, 106.0005],
      coordinateMethod: 'RANDOM_WITHIN_TC2',
    } as HouseholdFacility;
    render(<FieldHouseMap households={[temporary]} canAdd canLink onAdd={vi.fn()} onSelect={vi.fn()} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    expect(await screen.findByText(/1 hộ\/nhóm địa chỉ · Điểm cam/)).toBeDefined();
    expect(screen.queryByText(/trong các ấp đã tải/)).toBeNull();
  });

  it('loads nothing by viewport below the hamlet zoom and asks the user to zoom in', async () => {
    serve({ global: true, territories: [], hamletIds: [] });
    mocks.zoom = 13;
    renderMap();
    expect(await screen.findByText('0 công trình')).toBeDefined();
    act(() => {
      mocks.handlers.get('moveend')?.();
    });
    expect(await screen.findByText('Phóng to để tải khối nhà của khu vực.')).toBeDefined();
    expect(fetched().filter(url => url.startsWith('/content/data/houses/') && !isIndex(url))).toEqual([]);
    mocks.zoom = 15;
    act(() => {
      mocks.handlers.get('moveend')?.();
    });
    expect(await screen.findByText('1 công trình')).toBeDefined();
    expect(fetched()).toContain(HAMLET_URL);
    await waitFor(() => expect(screen.queryByText('Phóng to để tải khối nhà của khu vực.')).toBeNull());
  });

  it('loads the hamlet of a household before routing to its building from the household record', async () => {
    let release: (data: unknown) => void = () => undefined;
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => new Promise(r => (release = r)) });
    vi.stubGlobal('navigator', { ...navigator, geolocation: { watchPosition: vi.fn(() => 1), clearWatch: vi.fn() } });
    const inside = { ...household, coordinates: [10.0002, 106.0005] as [number, number] };
    render(
      <FieldHouseMap
        households={[inside]}
        canAdd
        canLink={false}
        onAdd={vi.fn()}
        onSelect={vi.fn()}
        navigation
        routeTarget={{ householdId: '1', nonce: 1 }}
      />,
    );
    act(() => {
      mocks.handlers.get('load')?.();
    });
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    expect(screen.queryByLabelText('Chỉ đường')).toBeNull();
    act(() => release(collection([house])));
    expect(await screen.findByLabelText('Chỉ đường')).toBeDefined();
    expect(screen.queryByText('Đích là vị trí tạm, chưa xác minh.')).toBeNull();
  });

  it('says the area could not be loaded when routing to a household whose hamlet fails', async () => {
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => Promise.reject(Error('offline')) });
    vi.stubGlobal('navigator', { ...navigator, geolocation: { watchPosition: vi.fn(() => 1), clearWatch: vi.fn() } });
    const inside = { ...household, coordinates: [10.0002, 106.0005] as [number, number] };
    render(
      <FieldHouseMap
        households={[inside]}
        canAdd
        canLink={false}
        onAdd={vi.fn()}
        onSelect={vi.fn()}
        navigation
        routeTarget={{ householdId: '1', nonce: 1 }}
      />,
    );
    act(() => {
      mocks.handlers.get('load')?.();
    });
    expect(await screen.findByText('Chưa tải được khối nhà khu vực này. Kiểm tra kết nối rồi thử lại.')).toBeDefined();
  });

  it('lets only the latest coordinate search fly and select when an earlier hamlet load finishes later', async () => {
    let release: (data: unknown) => void = () => undefined;
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => new Promise(r => (release = r)) });
    renderMap();
    expect(await screen.findByText('0 công trình')).toBeDefined();
    const input = screen.getByLabelText('Tìm nhanh hộ dân trên bản đồ 3D');
    fireEvent.change(input, { target: { value: '10.0004, 106.0005' } });
    await screen.findByText('Đi tới tọa độ');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    // A newer search outside every hamlet resolves at once.
    fireEvent.change(input, { target: { value: '12.5, 108.5' } });
    await screen.findByText('Đi tới tọa độ');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(mocks.flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [108.5, 12.5] })));
    act(() => release(collection([house])));
    expect(await screen.findByText('1 công trình')).toBeDefined();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(mocks.flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [108.5, 12.5] }));
    expect(screen.queryByRole('button', { name: 'Zoom tới khối nhà' })).toBeNull();
  });

  it('keeps a building the user picked while a household jump was still loading its hamlet', async () => {
    let release: (data: unknown) => void = () => undefined;
    const picked = {
      ...house,
      id: 'saved-b',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [106, 10.01],
            [106.001, 10.01],
            [106.001, 10.011],
            [106, 10.01],
          ],
        ],
      },
      properties: { ...house.properties, buildingId: 'saved-b', name: 'Nhà B' },
    } as FieldHouse;
    serve({ global: true, territories: [], hamletIds: [] }, { [HAMLET_URL]: () => new Promise(r => (release = r)) }, [picked]);
    const inside = { ...household, coordinates: [10.0002, 106.0005] as [number, number] };
    render(<FieldHouseMap households={[inside]} canAdd canLink={false} onAdd={vi.fn()} onSelect={vi.fn()} />);
    act(() => {
      mocks.handlers.get('load')?.();
    });
    expect(await screen.findByText('1 công trình')).toBeDefined();
    const input = screen.getByLabelText('Tìm nhanh hộ dân trên bản đồ 3D');
    fireEvent.change(input, { target: { value: 'Nguyễn A' } });
    await screen.findByRole('option', { name: /Nguyễn A/ });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    mocks.queryRenderedFeatures.mockReturnValue([{ layer: { id: 'houses-3d' }, properties: { buildingId: 'saved-b' } }]);
    act(() => {
      mocks.handlers.get('click')?.({ point: {}, lngLat: { lng: 106.0005, lat: 10.0004 } });
    });
    expect(await screen.findAllByText('Nhà B')).not.toHaveLength(0);
    const fits = mocks.fitBounds.mock.calls.length;
    act(() => release(collection([house])));
    expect(await screen.findByText('2 công trình')).toBeDefined();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(screen.getAllByText('Nhà B')).not.toHaveLength(0);
    expect(screen.queryByText('Khối nhà chưa liên kết hộ')).toBeNull();
    expect(mocks.fitBounds).toHaveBeenCalledTimes(fits);
  });

  it('frames the whole commune from the overview button before any building is loaded', async () => {
    serve({ global: true, territories: [], hamletIds: [] });
    renderMap();
    expect(await screen.findByText('0 công trình')).toBeDefined();
    const fits = mocks.fitBounds.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Toàn cảnh từ trên cao' }));
    expect(mocks.fitBounds).toHaveBeenCalledTimes(fits + 1);
    expect(mocks.fitBounds).toHaveBeenLastCalledWith(expect.any(Array), expect.objectContaining({ pitch: 0, bearing: 0 }));
  });

  it('starts the own hamlet before saved records arrive and keeps the saved manual values once they do', async () => {
    let releaseSaved: (data: unknown) => void = () => undefined;
    const base = { ...house, properties: { ...house.properties, height: 9.6, levels: 3, heightSource: 'google-2.5d-2023' } };
    const saved = { ...house, properties: { ...house.properties, height: 14, levels: 4, heightSource: 'manual' } } as FieldHouse;
    serve(
      { global: false, territories: [house.geometry], hamletIds: [1] },
      {
        [HAMLET_URL]: () => Promise.resolve(collection([base])),
        '/api/gis/field-buildings': () => new Promise(r => (releaseSaved = r)),
      },
    );
    vi.mocked(axios.post).mockResolvedValue({ data: { allowed: true } });
    renderMap();
    await waitFor(() => expect(fetched()).toContain(HAMLET_URL));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(screen.getByText('Đang tải công trình…')).toBeDefined();
    act(() => releaseSaved(collection([saved])));
    expect(await screen.findByText('1 công trình')).toBeDefined();
    const lastHouses = mocks.setData.mock.calls
      .map(([data]) => data.features as FieldHouse[])
      .filter(features => features.some(feature => feature.properties?.buildingId === 'badiem-test' && 'height' in feature.properties))
      .at(-1)!;
    expect(lastHouses.filter(feature => feature.properties.buildingId === 'badiem-test')).toHaveLength(1);
    selectHouse();
    expect(screen.getByText('Cán bộ đã xác minh')).toBeDefined();
  });

  it('loads the hamlet picked in the hamlet scope selector even below the viewport zoom', async () => {
    const outline = (hamletId: number, name: string) => ({ ...house, properties: { hamletId, name } });
    serve({ global: true, territories: [], hamletIds: [] });
    const original = vi.mocked(axios.get).getMockImplementation()!;
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url).endsWith('/boundaries')
        ? Promise.resolve({ data: collection([outline(2, 'Ấp khác'), outline(1, 'Ấp thử')] as FieldHouse[]) })
        : original(url, config),
    );
    mocks.zoom = 13;
    renderMap();
    expect(await screen.findByText('0 công trình')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Phạm vi ấp áp dụng Three.js'), { target: { value: '1' } });
    expect(await screen.findByText('1 công trình')).toBeDefined();
    expect(vi.mocked(axios.get).mock.calls.map(([url]) => String(url))).toContain(HAMLET_URL);
  });
});
