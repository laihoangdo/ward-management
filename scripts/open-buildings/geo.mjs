/** WGS84 lon/lat to UTM zone 48N (EPSG:32648), metres. */
export function wgs84ToUtm48(lon, lat) {
  const a = 6378137,
    f = 1 / 298.257223563,
    k0 = 0.9996,
    e2 = f * (2 - f),
    ep2 = e2 / (1 - e2);
  const phi = (lat * Math.PI) / 180,
    lam = (lon * Math.PI) / 180,
    lam0 = (105 * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2),
    T = Math.tan(phi) ** 2,
    C = ep2 * Math.cos(phi) ** 2,
    A = Math.cos(phi) * (lam - lam0);
  const M =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const x = k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5) / 120) + 500000;
  const y =
    k0 *
    (M +
      N *
        Math.tan(phi) *
        (A ** 2 / 2 + ((5 - T + 9 * C + 4 * C ** 2) * A ** 4) / 24 + ((61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6) / 720));
  return [x, y];
}

/**
 * Scanline-fill polygon rings (outer + holes, even-odd) and call visit(i, j) for each pixel
 * whose centre is inside. toPixel maps a ring vertex to fractional pixel coordinates (col, row);
 * pixel centres sit at (i + 0.5, j + 0.5).
 */
export function rasterizePolygon(rings, toPixel, width, height, visit) {
  const pts = rings.map(r => r.map(([x, y]) => toPixel(x, y)));
  let minY = Infinity,
    maxY = -Infinity;
  for (const r of pts)
    for (const p of r) {
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
  if (!Number.isFinite(minY)) return;
  const j0 = Math.max(0, Math.floor(minY - 0.5)),
    j1 = Math.min(height - 1, Math.ceil(maxY - 0.5));
  for (let j = j0; j <= j1; j++) {
    const yc = j + 0.5;
    const xs = [];
    for (const r of pts) {
      for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
        const [xa, ya] = r[a],
          [xb, yb] = r[b];
        if (ya > yc !== yb > yc) xs.push(xa + ((yc - ya) * (xb - xa)) / (yb - ya));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil(xs[k] - 0.5)),
        i1 = Math.min(width - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
      for (let i = i0; i <= i1; i++) visit(i, j);
    }
  }
}
