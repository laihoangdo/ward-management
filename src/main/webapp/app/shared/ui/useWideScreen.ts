import { useEffect, useState } from 'react';

/** Desktop breakpoint: from here a list and its detail sit side by side and the sidebar is docked. */
export const WIDE_SCREEN_QUERY = '(min-width: 1024px)';

/**
 * True from 1024px up ({@link WIDE_SCREEN_QUERY}).
 * `fallback` is used where matchMedia is unavailable (some test environments, very old browsers).
 */
export function useWideScreen(fallback = false): boolean {
  const [wide, setWide] = useState(() =>
    typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_SCREEN_QUERY).matches : fallback,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(WIDE_SCREEN_QUERY);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}
