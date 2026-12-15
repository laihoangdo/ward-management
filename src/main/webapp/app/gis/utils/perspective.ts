/** A point in image pixels: `[x, y]`. */
export type Point = [number, number];
/** Corners of a quadrilateral in the order top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

/** Long side (px) of a straightened facade image. */
export const RECTIFIED_LONG_SIDE = 512;

/**
 * The 3×3 projective transform (row-major, h33 = 1) that maps each `src[i]` onto `dst[i]`.
 * Solves the 8 linear equations of the four point pairs by Gaussian elimination with partial pivoting.
 */
export function homography(src: readonly Point[], dst: readonly Point[]): number[] {
  if (src.length !== 4 || dst.length !== 4) throw Error('Cần đúng 4 cặp điểm.');
  const rows: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r;
    if (Math.abs(rows[pivot][col]) < 1e-12) throw Error('Bốn điểm góc không tạo thành tứ giác hợp lệ.');
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = rows[r][col] / rows[col][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) rows[r][c] -= factor * rows[col][c];
    }
  }
  const h = rows.map((row, i) => row[n] / row[i]);
  return [...h, 1];
}

/** Applies a homography from `homography` to a point. */
export function applyHomography(h: readonly number[], [x, y]: Point): Point {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Shortest edge (px) of a quadrilateral that can be straightened. */
export const MIN_QUAD_EDGE = 8;

/**
 * Whether `corners` (TL, TR, BR, BL) can be straightened: finite, every edge at least `minEdge` px, strictly convex
 * (the cross products of consecutive edges are non-zero and share one sign; rejects bow-ties, concave and collinear
 * corners), and the homography onto it is finite.
 */
export function isValidQuad(corners: Quad, minEdge = MIN_QUAD_EDGE): boolean {
  if (!corners.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const c = corners[(i + 2) % 4];
    if (distance(a, b) < minEdge) return false;
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-9) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  try {
    const h = homography(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      corners,
    );
    return h.every(Number.isFinite);
  } catch {
    return false;
  }
}

/**
 * Output size of a straightened facade: the aspect ratio of the average opposite edge lengths of the quadrilateral,
 * scaled so the long side is `longSide` px.
 */
export function rectifiedSize(corners: Quad, longSide = RECTIFIED_LONG_SIDE): { width: number; height: number } {
  const [tl, tr, br, bl] = corners;
  const width = (distance(tl, tr) + distance(bl, br)) / 2;
  const height = (distance(tl, bl) + distance(tr, br)) / 2;
  if (!(width > 0) || !(height > 0)) return { width: longSide, height: longSide };
  const scale = longSide / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function makeImageData(data: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): ImageData {
  // jsdom (tests) has no ImageData; browsers always do.
  return typeof ImageData === 'undefined' ? ({ data, width, height, colorSpace: 'srgb' } as ImageData) : new ImageData(data, width, height);
}

/**
 * Straightens the quadrilateral `corners` (TL, TR, BR, BL in image pixel coordinates, pixel edges at integers) of `image`
 * into an `outW × outH` image. Each output pixel centre is mapped back into the photo through the homography from the
 * output rectangle to the quadrilateral (the inverse of the straightening transform) and sampled bilinearly.
 */
export function rectify(image: ImageData, corners: Quad, outW: number, outH: number): ImageData {
  const width = Math.max(1, Math.round(outW));
  const height = Math.max(1, Math.round(outH));
  const h = homography(
    [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ],
    corners,
  );
  const { data: src, width: sw, height: sh } = image;
  const out = new Uint8ClampedArray(width * height * 4);
  const maxX = sw - 1;
  const maxY = sh - 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [px, py] = applyHomography(h, [x + 0.5, y + 0.5]);
      // Pixel centres of the photo sit at integer + 0.5; clamp to the edge pixels.
      const fx = Math.min(maxX, Math.max(0, px - 0.5));
      const fy = Math.min(maxY, Math.max(0, py - 0.5));
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = Math.min(maxX, x0 + 1);
      const y1 = Math.min(maxY, y0 + 1);
      const ax = fx - x0;
      const ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      const o = (y * width + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * ax;
        const bottom = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * ax;
        out[o + c] = Math.round(top + (bottom - top) * ay);
      }
    }
  }
  return makeImageData(out, width, height);
}
