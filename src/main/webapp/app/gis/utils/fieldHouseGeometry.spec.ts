import { describe, expect, it } from 'vitest';
import { FieldHouse, houseBounds, indexHouseholds, mergeSavedHouse, moveHouse, persistedHouse, validateDraft } from './fieldHouseGeometry';
import { HouseholdFacility } from '../types';
const square = [
  [106, 10],
  [106.001, 10],
  [106.001, 10.001],
  [106, 10.001],
  [106, 10],
];
const house = (id: string): FieldHouse => ({
  type: 'Feature',
  id,
  properties: { buildingId: id, height: 7 },
  geometry: { type: 'Polygon', coordinates: [square] },
});
const household = (id: string, coordinates: [number, number], estimated = false) =>
  ({ id, coordinates, coordinatesEstimated: estimated, status: 'normal' }) as HouseholdFacility;
describe('field map geometry', () => {
  it('never infers building links from TC2 random coordinates even if the estimated flag is missing', () => {
    const temporary = { ...household('temp', [10.0005, 106.0005]), coordinateMethod: 'RANDOM_WITHIN_TC2' };
    expect(indexHouseholds([house('a')], [temporary]).size).toBe(0);
  });

  it('moves all polygon rings and retains shape, closure and metadata', () => {
    const original = house('a');
    original.properties.householdIds = ['1'];
    original.geometry = {
      type: 'Polygon',
      coordinates: [
        square,
        [
          [106.0002, 10.0002],
          [106.0003, 10.0002],
          [106.0003, 10.0003],
          [106.0002, 10.0002],
        ],
      ],
    };
    const moved = moveHouse(original, 107, 11);
    const bounds = houseBounds(moved);
    expect((bounds[0] + bounds[2]) / 2).toBeCloseTo(107, 7);
    expect((bounds[1] + bounds[3]) / 2).toBeCloseTo(11, 7);
    expect(moved.geometry.coordinates).toHaveLength(2);
    expect(moved.properties.householdIds).toEqual(['1']);
    expect(original.geometry.coordinates[0][0]).toEqual([106, 10]);
    expect(moved.geometry.coordinates[0][0]).toEqual(moved.geometry.coordinates[0].at(-1));
  });
  it('preserves multipolygon components and rejects invalid destination', () => {
    const original = house('a');
    original.geometry = { type: 'MultiPolygon', coordinates: [[square], [square]] };
    expect(moveHouse(original, 107, 11).geometry.coordinates).toHaveLength(2);
    expect(() => moveHouse(original, NaN, 11)).toThrow();
    expect(() => moveHouse(original, 181, 11)).toThrow();
  });
  it('rejects incomplete, zero-area, repeated and intersecting footprints', () => {
    expect(
      validateDraft([
        [0, 0],
        [1, 1],
      ]),
    ).toBeTruthy();
    expect(
      validateDraft([
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
    ).toBeTruthy();
    expect(
      validateDraft([
        [0, 0],
        [0, 0],
        [1, 1],
      ]),
    ).toBeTruthy();
    expect(
      validateDraft([
        [0, 0],
        [1, 1],
        [0, 1],
        [1, 0],
      ]),
    ).toBeTruthy();
    expect(validateDraft(square.slice(0, -1))).toBeNull();
  });
  it('matches real locations, excludes estimates, and keeps explicit links after a move', () => {
    const a = house('a');
    const b = moveHouse(house('b'), 107, 11);
    b.properties.householdIds = ['1', '3'];
    const result = indexHouseholds(
      [a, b],
      [
        household('1', [10.0005, 106.0005]),
        household('2', [10.0005, 106.0005], true),
        household('3', [0, 0], true),
        household('4', [10.0005, 106.0005]),
      ],
    );
    expect(result.get('a')?.map(h => h.id)).toEqual(['4']);
    expect(result.get('b')?.map(h => h.id)).toEqual(['1', '3']);
  });

  describe('height source merge', () => {
    const withProps = (props: Partial<FieldHouse['properties']>): FieldHouse => ({
      ...house('a'),
      properties: { buildingId: 'a', height: 0, ...props },
    });
    const base = withProps({ height: 12.5, levels: 4, floorHeight: 3.5, heightSource: 'google-2.5d-2023', heightConfidence: 0.8 });

    it('takes base height for a saved estimated record', () => {
      const saved = withProps({ height: 6.4, estimated: true, heightSource: 'synthetic-visual-v1', householdIds: ['7'] });
      const merged = mergeSavedHouse(base, saved).properties;
      expect(merged.height).toBe(12.5);
      expect(merged.levels).toBe(4);
      expect(merged.heightSource).toBe('google-2.5d-2023');
      expect(merged.heightConfidence).toBe(0.8);
      expect(merged.householdIds).toEqual(['7']);
    });

    it('keeps a manually confirmed height', () => {
      const saved = withProps({ height: 7, estimated: false, heightSource: 'manual' });
      expect(mergeSavedHouse(base, saved).properties.height).toBe(7);
      expect(mergeSavedHouse(base, saved).properties.heightSource).toBe('manual');
    });

    it('keeps height of an appearance-edited record', () => {
      const saved = withProps({ height: 9, estimated: true, appearanceSource: 'manual' });
      expect(mergeSavedHouse(base, saved).properties.height).toBe(9);
    });

    it('drops stale manual source and levels when a confirmed house is saved as an estimated appearance edit', () => {
      const prevManual = withProps({ height: 14, levels: 4, floors: 4, floorHeight: 3.5, estimated: false, heightSource: 'manual' });
      const saved = withProps({ height: 9, estimated: true, appearanceSource: 'manual' });
      const merged = mergeSavedHouse(prevManual, saved).properties;
      expect(merged.height).toBe(9);
      expect(merged).not.toHaveProperty('heightSource');
      expect(merged).not.toHaveProperty('levels');
      expect(merged).not.toHaveProperty('heightConfidence');
    });

    it('drops base Google source when an officer edited height, using saved floors as levels', () => {
      const saved = withProps({ height: 14, floors: 4, estimated: false, appearanceSource: 'manual' });
      const merged = mergeSavedHouse(base, saved).properties;
      expect(merged.height).toBe(14);
      expect(merged).not.toHaveProperty('heightSource');
      expect(merged).not.toHaveProperty('heightConfidence');
      expect(merged.levels).toBe(4);
    });

    it('restricted record gets base height and no manual label', () => {
      const saved = {
        ...house('a'),
        properties: { buildingId: 'a', height: 3.2, estimated: true, householdIds: [], canManage: false },
      } as FieldHouse;
      const merged = mergeSavedHouse(base, saved).properties;
      expect(merged.height).toBe(12.5);
      expect(merged.heightSource).toBe('google-2.5d-2023');
    });

    it('keeps saved height when base has no height', () => {
      const noHeight = { ...base, properties: { buildingId: 'a' } } as unknown as FieldHouse;
      const saved = withProps({ height: 6.4, levels: 2, estimated: true, heightSource: 'synthetic-visual-v1' });
      const merged = mergeSavedHouse(noHeight, saved).properties;
      expect(merged.height).toBe(6.4);
      expect(merged.levels).toBe(2);
      expect(merged.heightSource).toBe('synthetic-visual-v1');
    });

    it('persists heightSource only when manual', () => {
      const manual = persistedHouse(
        withProps({ height: 7, levels: 2, floorHeight: 3.5, heightSource: 'manual', heightConfidence: 1 }),
      ).properties;
      expect(manual.heightSource).toBe('manual');
      expect(manual.levels).toBe(2);
      // A confirmed building reloads with its 3.5 m floor bands.
      expect(manual.floorHeight).toBe(3.5);
      expect(manual).not.toHaveProperty('heightConfidence');
      const google = persistedHouse(
        withProps({ height: 7, levels: 2, heightSource: 'google-2.5d-2023', heightConfidence: 0.5 }),
      ).properties;
      expect(google).not.toHaveProperty('heightSource');
      expect(google).not.toHaveProperty('levels');
      expect(google).not.toHaveProperty('floorHeight');
      expect(google).not.toHaveProperty('heightConfidence');
    });
  });
});
