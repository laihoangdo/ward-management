import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useListQuery } from './useListQuery';

type Row = { id: string };
const page = (ids: string[], total = ids.length) => ({ items: ids.map(id => ({ id })), total, pageSize: 30 });
const initialFilters = { status: 'ACTIVE', due: '' };

afterEach(() => {
  vi.useRealTimers();
});

describe('useListQuery', () => {
  it('loads page 0 with the non-empty filters on mount', async () => {
    const fetcher = vi.fn().mockResolvedValue(page(['a']));
    const { result } = renderHook(() => useListQuery<Row, typeof initialFilters>(fetcher, { initialFilters }));
    await waitFor(() => expect(result.current.rows).toEqual([{ id: 'a' }]));
    expect(fetcher).toHaveBeenCalledWith({ status: 'ACTIVE', page: 0 });
    expect(result.current.total).toBe(1);
    expect(result.current.pageSize).toBe(30);
  });

  it('goes back to page 0 when a filter changes', async () => {
    const fetcher = vi.fn().mockResolvedValue(page(['a'], 95));
    const { result } = renderHook(() => useListQuery<Row, typeof initialFilters>(fetcher, { initialFilters }));
    await waitFor(() => expect(result.current.total).toBe(95));
    act(() => result.current.setPage(1));
    await waitFor(() => expect(fetcher).toHaveBeenLastCalledWith({ status: 'ACTIVE', page: 1 }));
    act(() => result.current.setFilter('due', 'MANAGEMENT'));
    await waitFor(() => expect(fetcher).toHaveBeenLastCalledWith({ status: 'ACTIVE', due: 'MANAGEMENT', page: 0 }));
    expect(result.current.page).toBe(0);
  });

  it('debounces typing in search into one request with the trimmed text', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockResolvedValue(page([]));
    const { result } = renderHook(() => useListQuery<Row, typeof initialFilters>(fetcher, { initialFilters }));
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    fetcher.mockClear();
    act(() => result.current.setSearch('N'));
    act(() => result.current.setSearch('Ng'));
    act(() => result.current.setSearch(' Nguyễn '));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(fetcher).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith({ status: 'ACTIVE', page: 0, search: 'Nguyễn' });
  });

  it('ignores a response that arrives after a newer one', async () => {
    let releaseFirst: (v: unknown) => void = () => undefined;
    const fetcher = vi
      .fn()
      .mockImplementationOnce(() => new Promise(resolve => (releaseFirst = resolve)))
      .mockResolvedValueOnce(page(['new']));
    const { result } = renderHook(() => useListQuery<Row, typeof initialFilters>(fetcher, { initialFilters }));
    act(() => result.current.setFilter('status', 'ENDED'));
    await waitFor(() => expect(result.current.rows).toEqual([{ id: 'new' }]));
    await act(async () => {
      releaseFirst(page(['old']));
    });
    expect(result.current.rows).toEqual([{ id: 'new' }]);
  });

  it('keeps the previous rows and reports the error when a request fails', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(page(['a']))
      .mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useListQuery<Row, typeof initialFilters>(fetcher, { initialFilters }));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.rows).toEqual([{ id: 'a' }]);
    expect(result.current.loading).toBe(false);
  });
});
