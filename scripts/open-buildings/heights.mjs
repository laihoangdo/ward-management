export const BAND = { count: 0, height: 1, presence: 2 };
export const NODATA = -99;
export const PRESENCE_MIN = 0.5;
export const CONFIDENCE_MIN = 0.3;
export const FLOOR_HEIGHT = 3.5;

const MIN_HEIGHT = 2.5;
const MAX_HEIGHT = 70;
const MAX_LEVELS = 20;

function median(values) {
  const s = [...values].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Median height of the 2.5D pixels inside a footprint; confidence = built share of pixels with data. */
export function buildingHeight(samples) {
  const data = samples.filter(s => s.height >= 0);
  if (!data.length) return null;
  const built = data.filter(s => s.presence >= PRESENCE_MIN);
  const pool = built.length >= 4 ? built : data;
  const h = median(pool.map(s => s.height));
  return { height: Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, h)), confidence: built.length / data.length };
}

/** Grid search for the (dx, dy) metre shift that maximises score; baseline is the unshifted score. */
export function bestShift(score, maxM = 6, stepM = 0.5) {
  const baseline = score(0, 0);
  let best = { dxM: 0, dyM: 0, score: baseline };
  const n = Math.round(maxM / stepM);
  for (let iy = -n; iy <= n; iy++)
    for (let ix = -n; ix <= n; ix++) {
      const dxM = ix * stepM,
        dyM = iy * stepM;
      const s = score(dxM, dyM);
      if (s > best.score) best = { dxM, dyM, score: s };
    }
  return { ...best, baseline };
}

export function levelsFor(height) {
  return Math.min(MAX_LEVELS, Math.max(1, Math.round(height / FLOOR_HEIGHT)));
}
