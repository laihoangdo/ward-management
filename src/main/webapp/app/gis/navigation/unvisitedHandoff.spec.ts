import { expect, it, vi } from 'vitest';
import { unvisitedHandoff } from './unvisitedHandoff';

it('clears the shared search and opens the household list on unvisited households', () => {
  const clearSearch = vi.fn();
  const updateQuery = vi.fn();
  unvisitedHandoff({ canOpenHouseholds: true, clearSearch, updateQuery })!();
  expect(clearSearch).toHaveBeenCalledOnce();
  expect(updateQuery).toHaveBeenCalledWith(expect.objectContaining({ tab: 'households', due: 'UNVISITED', household: null }));
});

it('offers nothing to a user who cannot open the household list', () => {
  expect(unvisitedHandoff({ canOpenHouseholds: false, clearSearch: vi.fn(), updateQuery: vi.fn() })).toBeUndefined();
});
