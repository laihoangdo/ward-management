import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { fetchInspectionPhotos, useInspectionImageUrl } from '../gis/services/inspectionPhotos';
import type { InspectionPhoto } from '../gis/types';

const CATEGORY: Record<string, string> = {
  facade: 'Mặt tiền',
  business_sign: 'Biển hiệu',
  fire_safety: 'PCCC',
  general: 'Hiện trạng chung',
};

/** Server photos carry an ISO time; older ones may already be display text. */
const dayText = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('vi-VN');
};

function Thumb({ photo }: { photo: InspectionPhoto }) {
  const image = useInspectionImageUrl(photo.url);
  const alt = photo.caption || 'Ảnh hiện trạng';
  return (
    <li className="roster-photo">
      {image.src ? (
        <a href={image.src} target="_blank" rel="noopener noreferrer" title="Mở ảnh lớn">
          <img src={image.src} alt={alt} />
        </a>
      ) : (
        <span className="roster-photo-placeholder" role="img" aria-label={image.failed ? `${alt} (không tải được ảnh)` : alt}>
          {image.failed ? <ImageOff size={18} aria-hidden="true" /> : 'Đang tải…'}
        </span>
      )}
      <div className="roster-photo-meta">
        {photo.category && CATEGORY[photo.category] && <span className="roster-badge roster-badge--muted">{CATEGORY[photo.category]}</span>}
        {photo.caption && <span>{photo.caption}</span>}
        <span className="roster-subline">
          {dayText(photo.timestamp)}
          {photo.takenBy ? ` · ${photo.takenBy}` : ''}
        </span>
      </div>
    </li>
  );
}

/**
 * Field-inspection photos of a household taken with "Chụp ảnh hiện trạng" on the 3D map. Read-only here: they are added and
 * removed on the map, and served by the map's permission-checked photo endpoint.
 */
export default function HouseholdInspectionPhotos({ gisHouseholdId }: { gisHouseholdId?: number | string | null }) {
  const id = gisHouseholdId === null || gisHouseholdId === undefined ? '' : String(gisHouseholdId);
  const [photos, setPhotos] = useState<InspectionPhoto[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setPhotos([]);
    setError('');
    if (!id) return undefined;
    const controller = new AbortController();
    setLoading(true);
    fetchInspectionPhotos(id, controller.signal)
      .then(setPhotos)
      .catch(() => {
        if (!controller.signal.aborted) setError('Không tải được ảnh hiện trạng. Kiểm tra quyền và kết nối.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id]);

  return (
    <details open className="roster-subcard">
      <summary>Ảnh hiện trạng ({photos.length})</summary>
      {error && (
        <div role="alert" className="roster-error">
          {error}
        </div>
      )}
      {!id && <p className="roster-subline">Hộ chưa có trên bản đồ nên chưa có ảnh hiện trạng.</p>}
      {id && loading && (
        <p role="status" className="roster-subline">
          Đang tải ảnh hiện trạng…
        </p>
      )}
      {id && !loading && !error && photos.length === 0 && (
        <p className="roster-subline">Chưa có ảnh hiện trạng. Chụp ở bản đồ 3D: mở hộ, chọn “Chụp ảnh hiện trạng”.</p>
      )}
      {photos.length > 0 && (
        <ul className="roster-photo-grid" aria-label="Ảnh hiện trạng">
          {photos.map(p => (
            <Thumb key={p.id} photo={p} />
          ))}
        </ul>
      )}
    </details>
  );
}
