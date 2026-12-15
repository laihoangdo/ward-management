import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Camera, RotateCcw, Star, Trash2 } from 'lucide-react';
import type { FieldHouse } from '../utils/fieldHouseGeometry';
import {
  BuildingHouseholdPhoto,
  BuildingPhoto,
  BuildingPhotoListing,
  BuildingPhotoUpload,
  buildingPhotoService,
} from '../services/buildingPhotoService';
import { resizeImage } from '../utils/imageResize';
import { useLiveLocation } from '../navigation/useLiveLocation';
import { ResponsiveDialog } from '../../shared/ui';
import { InspectionImage } from './InspectionImage';
import { InspectionCameraModal } from './InspectionCameraModal';
import { FacadeCropAction } from './FacadeCropAction';

/** Long side of the stored photo and of its list thumbnail (px). */
export const FULL_MAX_SIDE = 1280;
export const THUMB_MAX_SIDE = 512;
export const UPLOAD_FAILED = 'Chưa tải được ảnh. Kiểm tra kết nối rồi thử lại.';
const NO_PERMISSION = 'Bạn chưa được cấp quyền thực hiện thao tác này.';

/** What an extra viewer action (e.g. "Cắt thẳng mặt tiền", added by a later task) may use. */
export interface BuildingPhotoViewerContext {
  buildingId: string;
  photo: BuildingPhoto;
  canManage: boolean;
  /** Puts an updated record of this photo into the list (e.g. after saving a rectified version). */
  replacePhoto: (photo: BuildingPhoto) => void;
  closeViewer: () => void;
}

export interface BuildingPhotoStripProps {
  house: FieldHouse;
  canManage: boolean;
  /** Saves the building when an upload is refused with 409 (no database record yet); the upload is then retried once. */
  onBeforeUpload: () => Promise<void>;
  /** Where the photo viewer dialog is mounted (the fullscreen element while the map is fullscreen). */
  portalContainer?: Element | null;
  /** Extra actions in the viewer of a building photo; rendered after "Dùng làm mặt tiền" / "Xóa ảnh". */
  viewerActions?: (context: BuildingPhotoViewerContext) => React.ReactNode;
  /** Called after every successful upload, delete, facade change and straightened-facade save (e.g. to refresh the map). */
  onPhotosChanged?: () => void;
}

type Viewing = { kind: 'building'; id: string } | { kind: 'household'; photo: BuildingHouseholdPhoto };
type Status = 'loading' | 'ready' | 'error' | 'hidden';

const EMPTY: BuildingPhotoListing = { photos: [], householdPhotos: [] };

function takenAtLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function uploadErrorMessage(err: unknown): string {
  return axios.isAxiosError(err) && err.response?.status === 403 ? NO_PERMISSION : UPLOAD_FAILED;
}

/**
 * Photos of the selected building in the 3D field map: its own photos (newest first, the facade photo marked), then the
 * inspection photos of its linked households. A manager can take a facade photo, choose the facade and delete photos.
 */
export function BuildingPhotoStrip({
  house,
  canManage,
  onBeforeUpload,
  portalContainer,
  viewerActions,
  onPhotosChanged,
}: BuildingPhotoStripProps) {
  const buildingId = house.properties.buildingId;
  const [listing, setListing] = useState<BuildingPhotoListing>(EMPTY);
  const [status, setStatus] = useState<Status>('loading');
  const [reload, setReload] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pending, setPending] = useState<BuildingPhotoUpload | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [viewing, setViewing] = useState<Viewing | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  // The capture position is read only while the camera is open; it is sent with the photo, nowhere else.
  const { fix } = useLiveLocation(cameraOpen);
  const fixRef = useRef(fix);
  fixRef.current = fix ?? fixRef.current;
  const openCamera = () => {
    // A fix from an earlier camera session must never be sent with this photo.
    fixRef.current = null;
    setCameraOpen(true);
  };
  // Photos uploaded since the list request started; a list read before they existed must not drop them.
  const uploadedRef = useRef<BuildingPhoto[]>([]);
  const changedRef = useRef(onPhotosChanged);
  changedRef.current = onPhotosChanged;
  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    uploadedRef.current = [];
    setStatus('loading');
    buildingPhotoService
      .list(buildingId, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        const missing = uploadedRef.current.filter(uploaded => !data.photos.some(p => p.id === uploaded.id));
        setListing(missing.length ? { ...data, photos: [...missing, ...data.photos] } : data);
        setStatus('ready');
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        // Out of the viewer's scope: the strip is simply not shown.
        setStatus(axios.isAxiosError(err) && err.response?.status === 403 ? 'hidden' : 'error');
      });
    return () => controller.abort();
  }, [buildingId, reload]);

  const send = useCallback(
    async (payload: BuildingPhotoUpload) => {
      setUploading(true);
      setUploadError('');
      try {
        let created: BuildingPhoto;
        try {
          created = await buildingPhotoService.upload(buildingId, payload);
        } catch (err) {
          // 409: the building has no database record yet. Save it, then try once more; any other error is final.
          // Uploading first never overwrites a newer save of the building made by someone else.
          if (!(axios.isAxiosError(err) && err.response?.status === 409)) throw err;
          try {
            await onBeforeUpload();
          } catch (saveError) {
            // A scope refusal from saving the building says why; retrying will not help, but the photo is kept.
            throw saveError instanceof Error && !axios.isAxiosError(saveError) && saveError.message
              ? Object.assign(saveError, { shown: true })
              : saveError;
          }
          created = await buildingPhotoService.upload(buildingId, payload);
        }
        if (!mountedRef.current) return;
        uploadedRef.current = [created, ...uploadedRef.current];
        setListing(previous => ({ ...previous, photos: [created, ...previous.photos.filter(p => p.id !== created.id)] }));
        setPending(null);
        changedRef.current?.();
      } catch (err) {
        if (!mountedRef.current) return;
        setUploadError((err as { shown?: boolean })?.shown ? (err as Error).message : uploadErrorMessage(err));
      } finally {
        if (mountedRef.current) setUploading(false);
      }
    },
    [buildingId, onBeforeUpload],
  );

  const saveCapture = async (dataUrl: string) => {
    // Resizing runs on the device; a failure here keeps the camera open with its own error.
    const [full, thumb] = await Promise.all([resizeImage(dataUrl, FULL_MAX_SIDE), resizeImage(dataUrl, THUMB_MAX_SIDE)]);
    const position = fixRef.current?.position;
    const payload: BuildingPhotoUpload = position ? { full, thumb, lon: position[0], lat: position[1] } : { full, thumb };
    setPending(payload);
    // Upload problems are reported in the strip with a retry, so the camera closes either way.
    void send(payload);
  };

  const viewedBuildingPhoto = viewing?.kind === 'building' ? (listing.photos.find(photo => photo.id === viewing.id) ?? null) : null;
  const closeViewer = () => {
    setViewing(null);
    setConfirmDelete(false);
    setActionError('');
  };
  const replacePhoto = (updated: BuildingPhoto) =>
    setListing(previous => ({ ...previous, photos: previous.photos.map(photo => (photo.id === updated.id ? updated : photo)) }));

  const runAction = async (action: () => Promise<void>) => {
    setActionBusy(true);
    setActionError('');
    try {
      await action();
    } catch (err) {
      if (mountedRef.current)
        setActionError(
          axios.isAxiosError(err) && err.response?.status === 403 ? NO_PERMISSION : 'Chưa lưu được thay đổi. Kiểm tra kết nối rồi thử lại.',
        );
    } finally {
      if (mountedRef.current) setActionBusy(false);
    }
  };
  const chooseFacade = (photo: BuildingPhoto) =>
    runAction(async () => {
      const updated = await buildingPhotoService.setFacade(buildingId, photo.id);
      setListing(previous => ({
        ...previous,
        photos: previous.photos.map(p => (p.id === photo.id ? { ...p, ...updated, useAsFacade: true } : { ...p, useAsFacade: false })),
      }));
      changedRef.current?.();
    });
  const removePhoto = (photo: BuildingPhoto) =>
    runAction(async () => {
      await buildingPhotoService.remove(buildingId, photo.id);
      uploadedRef.current = uploadedRef.current.filter(p => p.id !== photo.id);
      setListing(previous => ({ ...previous, photos: previous.photos.filter(p => p.id !== photo.id) }));
      closeViewer();
      changedRef.current?.();
    });
  const rectifiedSaved = (updated: BuildingPhoto) => {
    replacePhoto(updated);
    changedRef.current?.();
  };

  const total = listing.photos.length + listing.householdPhotos.length;
  if (status === 'hidden') return null;
  // A viewer who cannot add photos sees nothing until there is something to look at.
  if (!canManage && (status === 'loading' || (status === 'ready' && total === 0))) return null;

  return (
    <section className="field-photos" aria-label="Ảnh khối nhà">
      <div className="field-photos-head">
        <span className="field-photos-title">Ảnh khối nhà</span>
        {canManage && (
          <button type="button" className="field-photos-camera" disabled={uploading} onClick={openCamera}>
            <Camera aria-hidden="true" size={16} />
            <span>Chụp mặt tiền</span>
          </button>
        )}
      </div>
      {status === 'loading' && <p className="field-photos-note">Đang tải ảnh…</p>}
      {status === 'error' && (
        <p className="field-photos-note">
          Chưa tải được ảnh của khối nhà.{' '}
          <button type="button" className="field-photos-link" onClick={() => setReload(value => value + 1)}>
            Tải lại ảnh
          </button>
        </p>
      )}
      {status === 'ready' && total === 0 && !uploading && <p className="field-photos-note">Chưa có ảnh của khối nhà này.</p>}
      {total > 0 && (
        <ul className="field-photos-list">
          {listing.photos.map(photo => (
            <li key={`b-${photo.id}`}>
              <button
                type="button"
                className="field-photo-thumb"
                aria-label={`Xem ảnh chụp ${takenAtLabel(photo.takenAt)}${photo.useAsFacade ? ' (mặt tiền)' : ''}`}
                onClick={() => setViewing({ kind: 'building', id: photo.id })}
              >
                <InspectionImage src={buildingPhotoService.contentUrl(buildingId, photo.id, 'thumb')} alt="Ảnh khối nhà" />
                {photo.useAsFacade && <span className="field-photo-badge">Mặt tiền</span>}
              </button>
            </li>
          ))}
          {listing.householdPhotos.map(photo => (
            <li key={`h-${photo.householdId}-${photo.id}`}>
              <button
                type="button"
                className="field-photo-thumb"
                aria-label={`Xem ảnh hồ sơ hộ${photo.caption ? `: ${photo.caption}` : ''}`}
                onClick={() => setViewing({ kind: 'household', photo })}
              >
                <InspectionImage src={photo.url} alt={photo.caption || 'Ảnh hồ sơ hộ'} />
                <span className="field-photo-badge field-photo-badge--household">Ảnh hồ sơ hộ</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {uploading && (
        <p className="field-photos-note" role="status">
          Đang tải ảnh lên…
        </p>
      )}
      {uploadError && !uploading && (
        <div className="field-photos-error" role="alert">
          <span>{uploadError}</span>
          {pending && (
            <button type="button" onClick={() => void send(pending)}>
              <RotateCcw aria-hidden="true" size={14} />
              <span>Thử lại</span>
            </button>
          )}
        </div>
      )}

      {canManage && (
        <InspectionCameraModal
          isOpen={cameraOpen}
          household={null}
          title="Chụp mặt tiền khối nhà"
          onClose={() => setCameraOpen(false)}
          onSaveImage={saveCapture}
        />
      )}

      <ResponsiveDialog
        open={viewing !== null && (viewing.kind === 'household' || viewedBuildingPhoto !== null)}
        onClose={closeViewer}
        title={viewing?.kind === 'household' ? 'Ảnh hồ sơ hộ' : 'Ảnh khối nhà'}
        subtitle={
          viewing?.kind === 'household'
            ? [viewing.photo.caption, viewing.photo.timestamp].filter(Boolean).join(' · ') || undefined
            : viewedBuildingPhoto
              ? `Chụp ${takenAtLabel(viewedBuildingPhoto.takenAt)}${viewedBuildingPhoto.useAsFacade ? ' · Đang dùng làm mặt tiền' : ''}`
              : undefined
        }
        size="lg"
        preventClose={actionBusy}
        closeDisabled={actionBusy}
        portalContainer={portalContainer}
        className="field-photo-viewer"
        footer={
          viewedBuildingPhoto && (canManage || viewerActions) ? (
            <ViewerActions
              photo={viewedBuildingPhoto}
              canManage={canManage}
              busy={actionBusy}
              error={actionError}
              confirmDelete={confirmDelete}
              onConfirmDelete={setConfirmDelete}
              onChooseFacade={() => void chooseFacade(viewedBuildingPhoto)}
              onRemove={() => void removePhoto(viewedBuildingPhoto)}
              extra={
                <>
                  {canManage && (
                    <FacadeCropAction
                      buildingId={buildingId}
                      photo={viewedBuildingPhoto}
                      replacePhoto={rectifiedSaved}
                      portalContainer={portalContainer}
                    />
                  )}
                  {viewerActions?.({ buildingId, photo: viewedBuildingPhoto, canManage, replacePhoto, closeViewer })}
                </>
              }
            />
          ) : undefined
        }
      >
        {viewing?.kind === 'household' && (
          <InspectionImage src={viewing.photo.url} alt={viewing.photo.caption || 'Ảnh hồ sơ hộ'} className="field-photo-full" />
        )}
        {viewedBuildingPhoto && (
          <InspectionImage
            src={buildingPhotoService.contentUrl(buildingId, viewedBuildingPhoto.id, 'full')}
            alt="Ảnh khối nhà"
            className="field-photo-full"
          />
        )}
      </ResponsiveDialog>
    </section>
  );
}

interface ViewerActionsProps {
  photo: BuildingPhoto;
  canManage: boolean;
  busy: boolean;
  error: string;
  confirmDelete: boolean;
  onConfirmDelete: (value: boolean) => void;
  onChooseFacade: () => void;
  onRemove: () => void;
  extra: React.ReactNode;
}

/** Footer of the viewer of a building photo: facade choice, delete (with a confirmation step) and any extra actions. */
function ViewerActions({
  photo,
  canManage,
  busy,
  error,
  confirmDelete,
  onConfirmDelete,
  onChooseFacade,
  onRemove,
  extra,
}: ViewerActionsProps) {
  return (
    <div className="field-photo-actions">
      {error && (
        <p className="field-photos-error" role="alert">
          {error}
        </p>
      )}
      {canManage && !confirmDelete && (
        <>
          <button
            type="button"
            className="field-photo-action field-photo-action--primary"
            disabled={busy || photo.useAsFacade}
            onClick={onChooseFacade}
          >
            <Star aria-hidden="true" size={16} />
            <span>Dùng làm mặt tiền</span>
          </button>
          <button type="button" className="field-photo-action" disabled={busy} onClick={() => onConfirmDelete(true)}>
            <Trash2 aria-hidden="true" size={16} />
            <span>Xóa ảnh</span>
          </button>
        </>
      )}
      {canManage && confirmDelete && (
        <>
          <span className="field-photo-confirm">Xóa vĩnh viễn ảnh này?</span>
          <button type="button" className="field-photo-action field-photo-action--danger" disabled={busy} onClick={onRemove}>
            Xác nhận xóa ảnh
          </button>
          <button type="button" className="field-photo-action" disabled={busy} onClick={() => onConfirmDelete(false)}>
            Hủy
          </button>
        </>
      )}
      {!confirmDelete && extra}
    </div>
  );
}

export default BuildingPhotoStrip;
