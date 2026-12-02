import { RECORD_QUERY_KEYS } from '../utils/useRouteQuery';

/**
 * "Hộ chưa thăm" on the overview opens the household list filtered on unvisited households. The overview search is shared
 * with that list, so it is cleared first; otherwise the list would show only the searched part of the counted households.
 * Users who cannot open the household list get no button.
 */
export function unvisitedHandoff({
  canOpenHouseholds,
  clearSearch,
  updateQuery,
}: {
  canOpenHouseholds: boolean;
  clearSearch: () => void;
  updateQuery: (values: Record<string, string | null>) => void;
}): (() => void) | undefined {
  if (!canOpenHouseholds) return undefined;
  return () => {
    clearSearch();
    updateQuery({ tab: 'households', ...RECORD_QUERY_KEYS, page: null, section: null, rosterTab: null, due: 'UNVISITED' });
  };
}
