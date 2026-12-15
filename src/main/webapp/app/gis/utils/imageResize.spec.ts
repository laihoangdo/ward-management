import { afterEach, expect, it, vi } from 'vitest';
import { resizeImage } from './imageResize';

class FakeImage {
  width = 0;
  height = 0;
  naturalWidth = 0;
  naturalHeight = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    setTimeout(() => {
      if (value.includes('broken')) {
        this.onerror?.();
        return;
      }
      const [w, h] = value.includes('tall') ? [600, 1200] : value.includes('small') ? [300, 200] : [2000, 1000];
      this.width = this.naturalWidth = w;
      this.height = this.naturalHeight = h;
      this.onload?.();
    });
  }
}

const drawImage = vi.fn();
const toDataURL = vi.fn(function (this: HTMLCanvasElement, type?: string, quality?: number) {
  return `data:${type};size=${this.width}x${this.height};q=${quality}`;
});

function stubCanvas() {
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(toDataURL);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  drawImage.mockClear();
});

it('scales the long side down to maxSide, keeps the aspect ratio and encodes JPEG', async () => {
  stubCanvas();
  await expect(resizeImage('data:image/jpeg;base64,wide', 512)).resolves.toBe('data:image/jpeg;size=512x256;q=0.82');
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 512, 256);
});

it('scales a portrait image by its height and honours the quality argument', async () => {
  stubCanvas();
  await expect(resizeImage('data:image/jpeg;base64,tall', 600, 0.7)).resolves.toBe('data:image/jpeg;size=300x600;q=0.7');
});

it('never enlarges an image smaller than maxSide', async () => {
  stubCanvas();
  await expect(resizeImage('data:image/jpeg;base64,small', 1600)).resolves.toBe('data:image/jpeg;size=300x200;q=0.82');
});

it('rejects when the image cannot be decoded', async () => {
  stubCanvas();
  await expect(resizeImage('data:image/jpeg;base64,broken', 512)).rejects.toThrow('Không đọc được ảnh.');
});
