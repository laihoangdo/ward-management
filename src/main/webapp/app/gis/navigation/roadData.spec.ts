import { beforeEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import { loadRoadGraph, loadRoads, resetRoadGraph } from './roadData';

vi.mock('axios', () => ({ default: { get: vi.fn() } }));

describe('road data', () => {
  beforeEach(() => {
    resetRoadGraph();
    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.get).mockResolvedValue({ data: { type: 'FeatureCollection', features: [] } });
  });

  it('shares one request between loadRoads and loadRoadGraph', async () => {
    await Promise.all([loadRoads(), loadRoads(), loadRoadGraph()]);
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get).toHaveBeenCalledWith('/api/gis/roads');
  });

  it('retries after a failed download', async () => {
    vi.mocked(axios.get).mockRejectedValueOnce(new Error('offline'));
    await expect(loadRoads()).rejects.toThrow('offline');
    await expect(loadRoads()).resolves.toBeDefined();
    expect(axios.get).toHaveBeenCalledTimes(2);
  });
});
