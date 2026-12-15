import { AxiosError } from 'axios';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { FieldHouse } from '../utils/fieldHouseGeometry';
import { BuildingPhotoStrip } from './BuildingPhotoStrip';
import { buildingPhotoService } from '../services/buildingPhotoService';

vi.mock('../services/buildingPhotoService', () => ({
  buildingPhotoService: {
    list: vi.fn(),
    upload: vi.fn(),
    setFacade: vi.fn(),
    remove: vi.fn(),
    saveRectified: vi.fn(),
    contentUrl: vi.fn((b: string, p: string, v: string) => `/photos/${b}/${p}/${v}`),
    facadePhotos: vi.fn(),
  },
}));
vi.mock('../utils/imageResize', () => ({
  resizeImage: vi.fn((dataUrl: string, maxSide: number) => Promise.resolve(`${dataUrl}#${maxSide}`)),
}));
// The real image component fetches bytes through axios; here the URL is enough.
vi.mock('./InspectionImage', () => ({
  InspectionImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
// The camera itself is covered by InspectionCameraModal.spec; this stub hands a captured frame to onSaveImage.
vi.mock('./InspectionCameraModal', () => ({
  InspectionCameraModal: ({ isOpen, onSaveImage, onClose }: any) =>
    isOpen ? (
      <button
        type="button"
        onClick={async () => {
          await onSaveImage('data:image/jpeg;base64,CAPTURE', 'Mặt tiền');
          onClose();
        }}
      >
        Lưu ảnh giả lập
      </button>
    ) : null,
}));
// The crop editor itself is covered by FacadeCropEditor.spec; this stub hands a straightened image to onSave.
vi.mock('./FacadeCropEditor', () => ({
  FacadeCropEditor: ({ imageUrl, onSave, onCancel }: any) => (
    <div>
      <span>Trình cắt {imageUrl}</span>
      <button type="button" onClick={() => void onSave('data:image/jpeg;base64,RECTIFIED').catch(() => undefined)}>
        Lưu giả lập
      </button>
      <button type="button" onClick={onCancel}>
        Hủy cắt giả lập
      </button>
    </div>
  ),
}));

const service = vi.mocked(buildingPhotoService);
const house = {
  type: 'Feature',
  geometry: { type: 'Polygon', coordinates: [] },
  properties: { buildingId: 'b-1', height: 7 },
} as unknown as FieldHouse;
const photo = (id: string, takenAt: string, useAsFacade = false) => ({
  id,
  takenAt,
  useAsFacade,
  lat: null,
  lon: null,
  hasRectified: false,
  createdBy: 'synthetic',
});

beforeEach(() => {
  service.list.mockResolvedValue({
    photos: [photo('p-new', '2026-12-10T08:00:00Z', true), photo('p-old', '2026-12-01T08:00:00Z')],
    householdPhotos: [
      { householdId: 5, id: 'h-1', url: '/api/household-photo/h-1', caption: 'Ảnh hộ', category: 'facade', timestamp: '01/12/2026' },
    ],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('shows building thumbnails newest first, marks the facade photo, then the linked household photos', async () => {
  render(<BuildingPhotoStrip house={house} canManage={false} onBeforeUpload={vi.fn()} />);
  const items = await screen.findAllByRole('listitem');
  expect(items).toHaveLength(3);
  expect(within(items[0]).getByRole('img').getAttribute('src')).toBe('/photos/b-1/p-new/thumb');
  expect(within(items[0]).getByText('Mặt tiền')).toBeTruthy();
  expect(within(items[1]).getByRole('img').getAttribute('src')).toBe('/photos/b-1/p-old/thumb');
  expect(within(items[1]).queryByText('Mặt tiền')).toBeNull();
  expect(within(items[2]).getByText('Ảnh hồ sơ hộ')).toBeTruthy();
  expect(within(items[2]).getByRole('img').getAttribute('src')).toBe('/api/household-photo/h-1');
  expect(service.list).toHaveBeenCalledWith('b-1', expect.anything());
});

it('hides the camera button from a viewer who may not manage the building', async () => {
  render(<BuildingPhotoStrip house={house} canManage={false} onBeforeUpload={vi.fn()} />);
  await screen.findAllByRole('listitem');
  expect(screen.queryByRole('button', { name: /Chụp mặt tiền/ })).toBeNull();
});

it('uploads first and saves the building only when the server answers 409, then retries once', async () => {
  const order: string[] = [];
  const onBeforeUpload = vi.fn(async () => {
    order.push('save-building');
  });
  let attempts = 0;
  service.upload.mockImplementation(async () => {
    order.push('upload');
    if (++attempts === 1) throw new AxiosError('Khối nhà chưa được lưu', 'ERR_BAD_REQUEST', undefined, undefined, { status: 409 } as never);
    return photo('p-fresh', '2026-12-10T09:00:00Z');
  });
  const onPhotosChanged = vi.fn();
  render(<BuildingPhotoStrip house={house} canManage onBeforeUpload={onBeforeUpload} onPhotosChanged={onPhotosChanged} />);
  await screen.findAllByRole('listitem');
  fireEvent.click(screen.getByRole('button', { name: /Chụp mặt tiền/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh giả lập' }));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(4));
  expect(onPhotosChanged).toHaveBeenCalledTimes(1);
  expect(order).toEqual(['upload', 'save-building', 'upload']);
  expect(service.upload).toHaveBeenCalledWith(
    'b-1',
    expect.objectContaining({ full: 'data:image/jpeg;base64,CAPTURE#1280', thumb: 'data:image/jpeg;base64,CAPTURE#512' }),
  );
  expect(within(screen.getAllByRole('listitem')[0]).getByRole('img').getAttribute('src')).toBe('/photos/b-1/p-fresh/thumb');
});

it('does not save the building when the upload succeeds straight away', async () => {
  const onBeforeUpload = vi.fn(async () => undefined);
  service.upload.mockResolvedValue(photo('p-fresh', '2026-12-10T09:00:00Z'));
  render(<BuildingPhotoStrip house={house} canManage onBeforeUpload={onBeforeUpload} />);
  await screen.findAllByRole('listitem');
  fireEvent.click(screen.getByRole('button', { name: /Chụp mặt tiền/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh giả lập' }));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(4));
  expect(service.upload).toHaveBeenCalledTimes(1);
  expect(onBeforeUpload).not.toHaveBeenCalled();
});

it('reports a failed upload with a retry and adds nothing to the list', async () => {
  service.upload.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(photo('p-retry', '2026-12-10T09:00:00Z'));
  render(<BuildingPhotoStrip house={house} canManage onBeforeUpload={vi.fn(async () => undefined)} />);
  await screen.findAllByRole('listitem');
  fireEvent.click(screen.getByRole('button', { name: /Chụp mặt tiền/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh giả lập' }));
  expect(await screen.findByText('Chưa tải được ảnh. Kiểm tra kết nối rồi thử lại.')).toBeTruthy();
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(4));
  expect(screen.queryByText('Chưa tải được ảnh. Kiểm tra kết nối rồi thử lại.')).toBeNull();
  expect(service.upload).toHaveBeenCalledTimes(2);
});

it('lets a manager choose the facade photo and delete a photo from the viewer, with an extension slot for more actions', async () => {
  service.setFacade.mockResolvedValue(photo('p-old', '2026-12-01T08:00:00Z', true));
  service.remove.mockResolvedValue(undefined);
  const onPhotosChanged = vi.fn();
  render(
    <BuildingPhotoStrip
      house={house}
      canManage
      onBeforeUpload={vi.fn()}
      onPhotosChanged={onPhotosChanged}
      viewerActions={({ photo: viewed }) => <button type="button">Thao tác thêm {viewed.id}</button>}
    />,
  );
  const items = await screen.findAllByRole('listitem');
  fireEvent.click(within(items[1]).getByRole('button'));
  expect(screen.getByRole('button', { name: 'Thao tác thêm p-old' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Dùng làm mặt tiền' }));
  await waitFor(() => expect(service.setFacade).toHaveBeenCalledWith('b-1', 'p-old'));
  await waitFor(() => expect(within(screen.getAllByRole('listitem')[1]).getByText('Mặt tiền')).toBeTruthy());
  expect(within(screen.getAllByRole('listitem')[0]).queryByText('Mặt tiền')).toBeNull();
  expect(onPhotosChanged).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh' }));
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa ảnh' }));
  await waitFor(() => expect(service.remove).toHaveBeenCalledWith('b-1', 'p-old'));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
  expect(onPhotosChanged).toHaveBeenCalledTimes(2);
});

it('does not tell the map about photo changes that failed', async () => {
  service.setFacade.mockRejectedValue(new Error('Network Error'));
  service.upload.mockRejectedValue(new Error('Network Error'));
  const onPhotosChanged = vi.fn();
  render(<BuildingPhotoStrip house={house} canManage onBeforeUpload={vi.fn(async () => undefined)} onPhotosChanged={onPhotosChanged} />);
  const items = await screen.findAllByRole('listitem');
  fireEvent.click(screen.getByRole('button', { name: /Chụp mặt tiền/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh giả lập' }));
  expect(await screen.findByText('Chưa tải được ảnh. Kiểm tra kết nối rồi thử lại.')).toBeTruthy();
  fireEvent.click(within(items[1]).getByRole('button'));
  fireEvent.click(screen.getByRole('button', { name: 'Dùng làm mặt tiền' }));
  expect(await screen.findByText('Chưa lưu được thay đổi. Kiểm tra kết nối rồi thử lại.')).toBeTruthy();
  expect(onPhotosChanged).not.toHaveBeenCalled();
});

it('keeps a photo uploaded before the first list arrived', async () => {
  let resolveList: (value: Awaited<ReturnType<typeof service.list>>) => void = () => undefined;
  service.list.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        resolveList = resolve;
      }),
  );
  service.upload.mockResolvedValue(photo('p-fresh', '2026-12-10T09:00:00Z'));
  render(<BuildingPhotoStrip house={house} canManage onBeforeUpload={vi.fn(async () => undefined)} />);
  fireEvent.click(screen.getByRole('button', { name: /Chụp mặt tiền/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh giả lập' }));
  await waitFor(() => expect(service.upload).toHaveBeenCalled());
  // The list was read before the upload, so it does not contain the new photo.
  resolveList({ photos: [photo('p-old', '2026-12-01T08:00:00Z')], householdPhotos: [] });
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
  const items = screen.getAllByRole('listitem');
  expect(within(items[0]).getByRole('img').getAttribute('src')).toBe('/photos/b-1/p-fresh/thumb');
  expect(within(items[1]).getByRole('img').getAttribute('src')).toBe('/photos/b-1/p-old/thumb');
});

it('never sends the position of an earlier camera session with a later photo', async () => {
  const secure = Object.getOwnPropertyDescriptor(window, 'isSecureContext');
  const geolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  let session = 0;
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      watchPosition: vi.fn((success: PositionCallback) => {
        session += 1;
        // Only the first camera session gets a GPS fix.
        if (session === 1) {
          success({
            coords: { longitude: 106.6, latitude: 10.8, accuracy: 5, heading: null, speed: null },
            timestamp: 1,
          } as unknown as GeolocationPosition);
        }
        return session;
      }),
      clearWatch: vi.fn(),
    },
  });
  try {
    service.upload.mockResolvedValueOnce(photo('p-a', '2026-12-10T09:00:00Z')).mockResolvedValueOnce(photo('p-b', '2026-12-10T09:05:00Z'));
    render(<BuildingPhotoStrip house={house} canManage onBeforeUpload={vi.fn(async () => undefined)} />);
    await screen.findAllByRole('listitem');
    fireEvent.click(screen.getByRole('button', { name: /Chụp mặt tiền/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh giả lập' }));
    await waitFor(() => expect(service.upload).toHaveBeenCalledTimes(1));
    expect(service.upload.mock.calls[0][1]).toEqual(expect.objectContaining({ lon: 106.6, lat: 10.8 }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Chụp mặt tiền/ }).hasAttribute('disabled')).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /Chụp mặt tiền/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh giả lập' }));
    await waitFor(() => expect(service.upload).toHaveBeenCalledTimes(2));
    expect(service.upload.mock.calls[1][1]).not.toHaveProperty('lat');
    expect(service.upload.mock.calls[1][1]).not.toHaveProperty('lon');
  } finally {
    if (secure) Object.defineProperty(window, 'isSecureContext', secure);
    else delete (window as { isSecureContext?: boolean }).isSecureContext;
    if (geolocation) Object.defineProperty(navigator, 'geolocation', geolocation);
    else delete (navigator as { geolocation?: Geolocation }).geolocation;
  }
});

it('offers no facade or delete actions to a viewer', async () => {
  render(<BuildingPhotoStrip house={house} canManage={false} onBeforeUpload={vi.fn()} />);
  const items = await screen.findAllByRole('listitem');
  fireEvent.click(within(items[1]).getByRole('button'));
  expect(screen.queryByRole('button', { name: 'Dùng làm mặt tiền' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Xóa ảnh' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Cắt thẳng mặt tiền' })).toBeNull();
});

it('lets a manager straighten a photo and marks it as having a straightened facade', async () => {
  service.saveRectified.mockResolvedValue({ ...photo('p-old', '2026-12-01T08:00:00Z'), hasRectified: true });
  const onPhotosChanged = vi.fn();
  render(<BuildingPhotoStrip house={house} canManage onBeforeUpload={vi.fn()} onPhotosChanged={onPhotosChanged} />);
  const items = await screen.findAllByRole('listitem');
  fireEvent.click(within(items[1]).getByRole('button'));
  expect(screen.queryByText('Đã có ảnh mặt tiền cắt thẳng')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cắt thẳng mặt tiền' }));
  expect(screen.getByText('Trình cắt /photos/b-1/p-old/full')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Lưu giả lập' }));
  await waitFor(() => expect(service.saveRectified).toHaveBeenCalledWith('b-1', 'p-old', 'data:image/jpeg;base64,RECTIFIED'));
  await waitFor(() => expect(screen.queryByText('Trình cắt /photos/b-1/p-old/full')).toBeNull());
  expect(screen.getByText('Đã có ảnh mặt tiền cắt thẳng')).toBeTruthy();
  expect(onPhotosChanged).toHaveBeenCalledTimes(1);
});
