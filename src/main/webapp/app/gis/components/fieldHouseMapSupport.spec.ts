import { describe, expect, it } from 'vitest';
import { mergeHamletHouses, mergeSavedHouses } from './fieldHouseMapSupport';
import { FieldHouse } from '../utils/fieldHouseGeometry';

const footprint = (buildingId: string, properties: Partial<FieldHouse['properties']> = {}): FieldHouse => ({
  type: 'Feature',
  id: buildingId,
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
  properties: { buildingId, height: 7, ...properties },
});

describe('mergeHamletHouses', () => {
  it('keeps the existing entry over the arriving base footprint, in its place, and appends new buildings in order', () => {
    const saved = footprint('b', { height: 14, levels: 4, heightSource: 'manual', name: 'Nhà đã lưu' });
    const previous = [footprint('a'), saved];
    const base = footprint('b', { height: 9.6, levels: 3, heightSource: 'google-2.5d-2023', wallColor: '#ddccbb' });

    const next = mergeHamletHouses(previous, [footprint('c'), base, footprint('d')]);

    expect(next.map(house => house.properties.buildingId)).toEqual(['a', 'b', 'c', 'd']);
    expect(next[1].properties).toMatchObject({ height: 14, levels: 4, heightSource: 'manual', name: 'Nhà đã lưu', wallColor: '#ddccbb' });
    expect(previous.map(house => house.properties.buildingId)).toEqual(['a', 'b']);
  });

  it('never adds the same building twice from one hamlet batch', () => {
    const next = mergeHamletHouses([], [footprint('a'), footprint('a', { height: 9 })]);
    expect(next).toHaveLength(1);
  });
});

describe('mergeSavedHouses', () => {
  it('gives the same building whether the saved record or the hamlet footprint arrives first', () => {
    const saved = footprint('b', { height: 14, levels: 4, heightSource: 'manual' });
    const base = footprint('b', { height: 9.6, levels: 3, heightSource: 'google-2.5d-2023', wallColor: '#ddccbb' });

    const hamletFirst = mergeSavedHouses(mergeHamletHouses([footprint('a')], [base]), [saved, footprint('c')]);
    const savedFirst = mergeHamletHouses(mergeSavedHouses([footprint('a')], [saved, footprint('c')]), [base]);

    expect(hamletFirst.map(house => house.properties.buildingId)).toEqual(['a', 'b', 'c']);
    expect(hamletFirst[1].properties).toMatchObject({ height: 14, levels: 4, heightSource: 'manual', wallColor: '#ddccbb' });
    expect(savedFirst.find(house => house.properties.buildingId === 'b')!.properties).toEqual(hamletFirst[1].properties);
  });
});
