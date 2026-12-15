import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FacadeCropEditor } from './FacadeCropEditor';

const IMAGE = 'data:image/jpeg;base64,SYNTHETIC';

/** jsdom never decodes images: give the photo a natural size and fire its load event. */
function loadPhoto(width = 1000, height = 800) {
  const img = screen.getByAltText('Ảnh mặt tiền cần cắt thẳng') as HTMLImageElement;
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width });
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: height });
  fireEvent.load(img);
  return img;
}

const position = (handle: HTMLElement) => [Number(handle.dataset.x), Number(handle.dataset.y)];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('shows four labelled corner handles once the photo is loaded', () => {
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={vi.fn()} onCancel={vi.fn()} />);
  expect(screen.queryByRole('button', { name: 'Góc trên trái' })).toBeNull();
  loadPhoto();
  for (const name of ['Góc trên trái', 'Góc trên phải', 'Góc dưới phải', 'Góc dưới trái']) {
    expect(screen.getByRole('button', { name })).toBeTruthy();
  }
  // Starts inset from the photo edges: TL at 10 % of 1000 × 800.
  expect(position(screen.getByRole('button', { name: 'Góc trên trái' }))).toEqual([100, 80]);
});

it('moves the focused corner by exactly 1 px with an arrow key and 10 px with Shift', () => {
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={vi.fn()} onCancel={vi.fn()} />);
  loadPhoto();
  const corner = screen.getByRole('button', { name: 'Góc trên phải' });
  const [x, y] = position(corner);
  fireEvent.keyDown(corner, { key: 'ArrowRight' });
  expect(position(corner)).toEqual([x + 1, y]);
  fireEvent.keyDown(corner, { key: 'ArrowDown' });
  expect(position(corner)).toEqual([x + 1, y + 1]);
  fireEvent.keyDown(corner, { key: 'ArrowLeft', shiftKey: true });
  expect(position(corner)).toEqual([x - 9, y + 1]);
  // Other corners stay put.
  expect(position(screen.getByRole('button', { name: 'Góc trên trái' }))).toEqual([100, 80]);
});

it('keeps a corner inside the photo', () => {
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={vi.fn()} onCancel={vi.fn()} />);
  loadPhoto(100, 100);
  const corner = screen.getByRole('button', { name: 'Góc trên trái' });
  for (let i = 0; i < 3; i++) fireEvent.keyDown(corner, { key: 'ArrowUp', shiftKey: true });
  expect(position(corner)).toEqual([10, 0]);
});

it('drags a corner with the pointer in photo pixels', () => {
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={vi.fn()} onCancel={vi.fn()} />);
  loadPhoto(1000, 800);
  const stage = screen.getByTestId('facade-crop-stage');
  vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 500,
    height: 400,
    right: 500,
    bottom: 400,
  } as DOMRect);
  const corner = screen.getByRole('button', { name: 'Góc dưới trái' });
  fireEvent.pointerDown(corner, { pointerId: 1, clientX: 50, clientY: 360 });
  fireEvent.pointerMove(corner, { pointerId: 1, clientX: 60, clientY: 350 });
  fireEvent.pointerUp(corner, { pointerId: 1 });
  expect(position(corner)).toEqual([120, 700]);
});

it('saves a 512 px JPEG of the straightened facade and reports a failure', async () => {
  const context = {
    drawImage: vi.fn(),
    getImageData: vi.fn((x: number, y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    })),
    createImageData: vi.fn((w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })),
    putImageData: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,RECTIFIED');
  const onSave = vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(undefined);
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={onSave} onCancel={vi.fn()} />);
  loadPhoto(100, 50);
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mặt tiền đã cắt' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Chưa lưu được mặt tiền đã cắt. Kiểm tra kết nối rồi thử lại.');
  expect(onSave).toHaveBeenCalledWith('data:image/jpeg;base64,RECTIFIED');
  expect(toDataURL).toHaveBeenCalledWith('image/jpeg', expect.any(Number));
  // Default corners span 80 × 40 photo px → 512 × 256.
  const output = context.putImageData.mock.calls[0][0] as ImageData;
  expect([output.width, output.height]).toEqual([512, 256]);
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mặt tiền đã cắt' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});

it('cancels without saving', () => {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={onSave} onCancel={onCancel} />);
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
  expect(onCancel).toHaveBeenCalled();
  expect(onSave).not.toHaveBeenCalled();
});

it('reports a failure to process the photo on the device without calling onSave', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const onSave = vi.fn();
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={onSave} onCancel={vi.fn()} />);
  loadPhoto(100, 50);
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mặt tiền đã cắt' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Không xử lý được ảnh trên thiết bị này.');
  expect(onSave).not.toHaveBeenCalled();
});

/** Drags a corner (grabbed exactly at its centre) to a photo pixel; the stage is shown 1:1 at the page origin. */
function dragTo(name: string, x: number, y: number) {
  const corner = screen.getByRole('button', { name });
  const [cx, cy] = position(corner);
  fireEvent.pointerDown(corner, { pointerId: 7, clientX: cx, clientY: cy });
  fireEvent.pointerMove(corner, { pointerId: 7, clientX: x, clientY: y });
  fireEvent.pointerUp(corner, { pointerId: 7 });
}

function renderSquare() {
  render(<FacadeCropEditor imageUrl={IMAGE} onSave={vi.fn()} onCancel={vi.fn()} />);
  loadPhoto(100, 100);
  vi.spyOn(screen.getByTestId('facade-crop-stage'), 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 100,
    height: 100,
    right: 100,
    bottom: 100,
  } as DOMRect);
}

const saveButton = () => screen.getByRole('button', { name: 'Lưu mặt tiền đã cắt' }) as HTMLButtonElement;
const HINT = 'Bốn góc phải tạo thành tứ giác lồi.';

it('allows saving a convex quadrilateral', () => {
  renderSquare();
  expect(saveButton().disabled).toBe(false);
  expect(screen.queryByText(HINT)).toBeNull();
});

it.each([
  ['a bow-tie', () => (dragTo('Góc trên phải', 90, 90), dragTo('Góc dưới phải', 90, 10))],
  ['a concave quadrilateral', () => dragTo('Góc trên phải', 30, 50)],
  ['three collinear corners', () => dragTo('Góc trên phải', 50, 50)],
  ['duplicate corners', () => dragTo('Góc trên phải', 10, 10)],
])('blocks saving %s and explains why', (_label, arrange) => {
  renderSquare();
  arrange();
  expect(saveButton().disabled).toBe(true);
  expect(screen.getByText(HINT)).toBeTruthy();
  expect(document.querySelector('.field-crop-outline--invalid')).not.toBeNull();
  // Moving the corners back makes it valid again.
  dragTo('Góc trên phải', 90, 10);
  dragTo('Góc dưới phải', 90, 90);
  expect(saveButton().disabled).toBe(false);
  expect(screen.queryByText(HINT)).toBeNull();
});

it('keeps the grab offset so the corner does not jump under the pointer', () => {
  renderSquare();
  const corner = screen.getByRole('button', { name: 'Góc dưới trái' });
  // Grabbed 4 px right of and 3 px above the corner centre (10, 90).
  fireEvent.pointerDown(corner, { pointerId: 2, clientX: 14, clientY: 87 });
  fireEvent.pointerMove(corner, { pointerId: 2, clientX: 14, clientY: 87 });
  expect(position(corner)).toEqual([10, 90]);
  fireEvent.pointerMove(corner, { pointerId: 2, clientX: 20, clientY: 80 });
  fireEvent.pointerUp(corner, { pointerId: 2 });
  expect(position(corner)).toEqual([16, 83]);
});

it('announces each corner position', () => {
  renderSquare();
  const corner = screen.getByRole('button', { name: 'Góc trên trái' });
  expect(corner.getAttribute('aria-description')).toBe('x 10, y 10');
  fireEvent.keyDown(corner, { key: 'ArrowRight' });
  expect(corner.getAttribute('aria-description')).toBe('x 11, y 10');
});
