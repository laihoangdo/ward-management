import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText } from '../util/apiError';

export type ListPage<T> = { items: T[]; total: number; pageSize?: number };
export type ListFetcher<T> = (params: Record<string, string | number>) => Promise<ListPage<T>>;

export interface ListQueryOptions<F> {
  initialFilters: F;
  /** Delay before a search change is sent (ms). */
  searchDebounceMs?: number;
  /** Page size used until the server reports its own. */
  defaultPageSize?: number;
}

export interface ListQuery<T, F> {
  rows: T[];
  total: number;
  /** Zero-based. */
  page: number;
  pageSize: number;
  filters: F;
  search: string;
  loading: boolean;
  error: string | null;
  setPage: (page: number) => void;
  setFilter: <K extends keyof F>(key: K, value: F[K]) => void;
  setFilters: (patch: Partial<F>) => void;
  setSearch: (search: string) => void;
  reload: () => void;
}

/**
 * Server-paged list state: filters, debounced search, page, loading and error.
 * Every filter or search change returns to the first page. Empty filter values are not sent.
 * A response that arrives after a newer request is ignored; a failed request keeps the rows already shown.
 */
export function useListQuery<T, F extends Record<string, string>>(
  fetcher: ListFetcher<T>,
  { initialFilters, searchDebounceMs = 300, defaultPageSize = 30 }: ListQueryOptions<F>,
): ListQuery<T, F> {
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const requestRef = useRef(0);

  const [filters, setFiltersState] = useState<F>(initialFilters);
  const [page, setPage] = useState(0);
  const [search, setSearchState] = useState('');
  const [sentSearch, setSentSearch] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (search.trim() === sentSearch) return undefined;
    const timer = window.setTimeout(() => setSentSearch(search.trim()), searchDebounceMs);
    return () => window.clearTimeout(timer);
  }, [search, sentSearch, searchDebounceMs]);

  useEffect(() => {
    const request = ++requestRef.current;
    const params: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(filters)) if (value) params[key] = value;
    params.page = page;
    if (sentSearch) params.search = sentSearch;
    setLoading(true);
    setError(null);
    fetcherRef
      .current(params)
      .then(data => {
        if (request !== requestRef.current) return;
        setRows(data.items);
        setTotal(data.total);
        if (data.pageSize) setPageSize(data.pageSize);
      })
      .catch((e: unknown) => {
        if (request === requestRef.current) setError(errorText(e));
      })
      .finally(() => {
        if (request === requestRef.current) setLoading(false);
      });
  }, [filters, page, sentSearch, reloadToken]);

  const setFilters = useCallback((patch: Partial<F>) => {
    setFiltersState(current => ({ ...current, ...patch }));
    setPage(0);
  }, []);
  const setFilter = useCallback(
    <K extends keyof F>(key: K, value: F[K]) => setFilters({ [key]: value } as unknown as Partial<F>),
    [setFilters],
  );
  const setSearch = useCallback((next: string) => {
    setSearchState(next);
    setPage(0);
  }, []);
  const reload = useCallback(() => setReloadToken(n => n + 1), []);

  return { rows, total, page, pageSize, filters, search, loading, error, setPage, setFilter, setFilters, setSearch, reload };
}
