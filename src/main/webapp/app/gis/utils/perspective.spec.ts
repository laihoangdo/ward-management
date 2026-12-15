import { describe, expect, it } from 'vitest';
import { applyHomography, homography, isValidQuad, rectifiedSize, rectify, type Point, type Quad } from './perspective';

/** A synthetic RGBA image whose pixel (x, y) has red = x * 10 + y, green = 7, blue = x * 40, alpha = 255. */
function syntheticImage(width: number, height: number): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i] = x * 10 + y;
      data[i + 1] = 7;
      data[i + 2] = x * 40;
      data[i + 3] = 255;
    }
  }
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

const pixel = (image: ImageData, x: number, y: number) =>
  Array.from(image.data.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 4));

describe('homography', () => {
  it('maps the unit square onto itself with the identity matrix', () => {
    const square: Point[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const h = homography(square, square);
    const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    expect(h).toHaveLength(9);
    h.forEach((value, i) => expect(Math.abs(value - identity[i])).toBeLessThan(1e-9));
  });

  it('maps each source corner onto its destination corner', () => {
    const src: Point[] = [
      [0, 0],
      [100, 0],
      [100, 50],
      [0, 50],
    ];
    const dst: Point[] = [
      [12, 8],
      [90, 20],
      [80, 70],
      [5, 60],
    ];
    const h = homography(src, dst);
    src.forEach((point, i) => {
      const [x, y] = applyHomography(h, point);
      expect(x).toBeCloseTo(dst[i][0], 9);
      expect(y).toBeCloseTo(dst[i][1], 9);
    });
  });
});

describe('rectify', () => {
  it('returns exactly the cropped pixels for an axis-aligned rectangle', () => {
    const image = syntheticImage(4, 4);
    const out = rectify(
      image,
      [
        [1, 1],
        [3, 1],
        [3, 3],
        [1, 3],
      ],
      2,
      2,
    );
    expect(out.width).toBe(2);
    expect(out.height).toBe(2);
    expect(pixel(out, 0, 0)).toEqual(pixel(image, 1, 1));
    expect(pixel(out, 1, 0)).toEqual(pixel(image, 2, 1));
    expect(pixel(out, 0, 1)).toEqual(pixel(image, 1, 2));
    expect(pixel(out, 1, 1)).toEqual(pixel(image, 2, 2));
  });

  it('samples the right colour in the middle of a known tilted quadrilateral', () => {
    // A 20×20 image: a red square at (8..11, 8..11) on blue. A tilted quadrilateral whose diagonals cross at (10, 10).
    const size = 20;
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const red = x >= 8 && x <= 11 && y >= 8 && y <= 11;
        data.set(red ? [255, 0, 0, 255] : [0, 0, 255, 255], i);
      }
    }
    const image = { data, width: size, height: size, colorSpace: 'srgb' } as ImageData;
    const out = rectify(
      image,
      [
        [3, 2],
        [18, 4],
        [17, 18],
        [2, 16],
      ],
      9,
      9,
    );
    expect(pixel(out, 4, 4)).toEqual([255, 0, 0, 255]);
    expect(pixel(out, 0, 0)).toEqual([0, 0, 255, 255]);
    expect(pixel(out, 8, 8)).toEqual([0, 0, 255, 255]);
  });
});

describe('rectifiedSize', () => {
  it('keeps the ratio of the average opposite edges with a 512 px long side', () => {
    expect(
      rectifiedSize([
        [0, 0],
        [200, 0],
        [200, 100],
        [0, 100],
      ]),
    ).toEqual({ width: 512, height: 256 });
    // Top 100, bottom 300 → width 200; left 150, right 250 → height 200.
    expect(
      rectifiedSize([
        [0, 0],
        [100, 0],
        [300, 150],
        [0, 150],
      ]),
    ).toEqual({ width: 512, height: 512 });
    // A tall facade: width 100, height 400.
    expect(
      rectifiedSize([
        [0, 0],
        [100, 0],
        [100, 400],
        [0, 400],
      ]),
    ).toEqual({ width: 128, height: 512 });
  });
});

describe('isValidQuad', () => {
  const square: Quad = [
    [10, 10],
    [90, 10],
    [90, 90],
    [10, 90],
  ];
  it('accepts a convex quadrilateral, clockwise or counter-clockwise', () => {
    expect(isValidQuad(square)).toBe(true);
    expect(
      isValidQuad([
        [3, 2],
        [18, 4],
        [17, 18],
        [2, 16],
      ]),
    ).toBe(true);
    expect(isValidQuad([square[0], square[3], square[2], square[1]])).toBe(true);
  });
  it('rejects a bow-tie', () => {
    expect(isValidQuad([square[0], square[2], square[1], square[3]])).toBe(false);
  });
  it('rejects a concave quadrilateral', () => {
    expect(isValidQuad([square[0], [30, 50], square[2], square[3]])).toBe(false);
  });
  it('rejects three collinear corners', () => {
    expect(isValidQuad([square[0], [50, 50], square[2], square[3]])).toBe(false);
  });
  it('rejects duplicate corners and edges shorter than 8 px', () => {
    expect(isValidQuad([square[0], square[0], square[2], square[3]])).toBe(false);
    expect(
      isValidQuad([
        [10, 10],
        [17, 10],
        [17, 90],
        [10, 90],
      ]),
    ).toBe(false);
    expect(
      isValidQuad([
        [10, 10],
        [18, 10],
        [18, 90],
        [10, 90],
      ]),
    ).toBe(true);
  });
  it('rejects non-finite corners', () => {
    expect(isValidQuad([square[0], [Number.NaN, 10], square[2], square[3]])).toBe(false);
  });
});
