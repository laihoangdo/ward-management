import { vi } from 'vitest';

/**
 * Test helper: makes `(min-width: 1024px)` match (desktop split view) or not (tablet/phone drawer).
 * happy-dom defaults to a 1024px window, so drawer tests must ask for a narrow viewport explicitly.
 * Undo with `vi.unstubAllGlobals()`.
 */
export function stubViewport(wide: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query === '(min-width: 1024px)' ? wide : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}
