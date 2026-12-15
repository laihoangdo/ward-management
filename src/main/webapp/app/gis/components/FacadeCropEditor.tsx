import React, { useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useInspectionImageUrl } from '../services/inspectionPhotos';
import { type Point, type Quad, isValidQuad, rectifiedSize, rectify } from '../utils/perspective';

export const SAVE_RECTIFIED_FAILED = 'Chưa lưu được mặt tiền đã cắt. Kiểm tra kết nối rồi thử lại.';
export const PROCESS_FAILED = 'Không xử lý được ảnh trên thiết bị này.';
export const INVALID_QUAD = 'Bốn góc phải tạo thành tứ giác lồi.';
const JPEG_QUALITY = 0.85;
/** Default corners start this far in from the photo edges. */
const INSET = 0.1;
const CORNER_LABELS = ['Góc trên trái', 'Góc trên phải', 'Góc dưới phải', 'Góc dưới trái'] as const;

export interface FacadeCropEditorProps {
  /** The full photo; loaded through the permission-checked photo endpoint (or a data URL). */
  imageUrl: string;
  /** Receives the straightened facade as a JPEG data URL; a rejection is shown with a retry. */
  onSave: (dataUrl: string) => Promise<void>;
  onCancel: () => void;
}

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

/** Draws the photo, straightens the quadrilateral and encodes it as a JPEG whose long side is 512 px. */
function straighten(img: HTMLImageElement, width: number, height: number, corners: Quad): string {
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  const sourceContext = source.getContext('2d');
  if (!sourceContext) throw Error('Thiết bị không xử lý được ảnh.');
  sourceContext.drawImage(img, 0, 0, width, height);
  const size = rectifiedSize(corners);
  const straightened = rectify(sourceContext.getImageData(0, 0, width, height), corners, size.width, size.height);
  const output = document.createElement('canvas');
  output.width = straightened.width;
  output.height = straightened.height;
  const outputContext = output.getContext('2d');
  if (!outputContext) throw Error('Thiết bị không xử lý được ảnh.');
  outputContext.putImageData(straightened, 0, 0);
  return output.toDataURL('image/jpeg', JPEG_QUALITY);
}

/**
 * Lets a manager mark the four corners of a facade on a photo (drag with mouse/touch, or Tab to a corner and move it with
 * the arrow keys: 1 px, Shift 10 px) and saves the straightened facade.
 */
export function FacadeCropEditor({ imageUrl, onSave, onCancel }: FacadeCropEditorProps) {
  const image = useInspectionImageUrl(imageUrl);
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Offset (photo px) from the pointer to the corner at pointer down, so the corner does not jump under the finger.
  const dragRef = useRef<{ index: number; pointerId: number; offset: Point } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [corners, setCorners] = useState<Quad | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const valid = corners !== null && isValidQuad(corners);
  const hintId = useId();

  const onImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
    if (!width || !height) return;
    setSize({ width, height });
    const [x0, y0, x1, y1] = [width * INSET, height * INSET, width * (1 - INSET), height * (1 - INSET)].map(Math.round);
    setCorners([
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ]);
  };

  const moveCorner = (index: number, point: Point) => {
    if (!size) return;
    const next: Point = [clamp(Math.round(point[0]), size.width), clamp(Math.round(point[1]), size.height)];
    setCorners(previous => (previous ? (previous.map((corner, i) => (i === index ? next : corner)) as Quad) : previous));
  };

  const onKeyDown = (index: number, event: React.KeyboardEvent) => {
    if (!corners) return;
    const step = event.shiftKey ? 10 : 1;
    const delta: Record<string, Point> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = delta[event.key];
    if (!move) return;
    event.preventDefault();
    moveCorner(index, [corners[index][0] + move[0], corners[index][1] + move[1]]);
  };

  const pointerToImage = (event: React.PointerEvent): Point | null => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !size || !rect.width || !rect.height) return null;
    return [((event.clientX - rect.left) / rect.width) * size.width, ((event.clientY - rect.top) / rect.height) * size.height];
  };

  const onPointerDown = (index: number, event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const point = pointerToImage(event);
    const corner = corners?.[index];
    const offset: Point = point && corner ? [corner[0] - point[0], corner[1] - point[1]] : [0, 0];
    dragRef.current = { index, pointerId: event.pointerId, offset };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = pointerToImage(event);
    if (point) moveCorner(drag.index, [point[0] + drag.offset[0], point[1] + drag.offset[1]]);
  };
  const endDrag = (event: React.PointerEvent) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const save = async () => {
    const img = imgRef.current;
    if (!img || !size || !corners || !isValidQuad(corners)) return;
    setSaving(true);
    setError('');
    let dataUrl: string;
    try {
      dataUrl = straighten(img, size.width, size.height, corners);
    } catch {
      // The device could not read or encode the pixels: retrying the connection will not help.
      setError(PROCESS_FAILED);
      setSaving(false);
      return;
    }
    try {
      await onSave(dataUrl);
    } catch {
      setError(SAVE_RECTIFIED_FAILED);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="field-crop">
      <p className="field-photos-note">
        Kéo 4 góc tới đúng 4 góc mặt tiền. Bàn phím: Tab chọn góc, phím mũi tên dịch 1 px (giữ Shift: 10 px).
      </p>
      {image.failed && <p className="field-photos-note">Không tải được ảnh để cắt.</p>}
      {!image.src && !image.failed && <p className="field-photos-note">Đang tải ảnh…</p>}
      {image.src && (
        <div ref={stageRef} className="field-crop-stage" data-testid="facade-crop-stage">
          <img
            ref={imgRef}
            src={image.src}
            alt="Ảnh mặt tiền cần cắt thẳng"
            className="field-crop-image"
            onLoad={onImageLoad}
            draggable={false}
          />
          {size && corners && (
            <>
              <svg
                className={`field-crop-outline${valid ? '' : ' field-crop-outline--invalid'}`}
                viewBox={`0 0 ${size.width} ${size.height}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <polygon points={corners.map(([x, y]) => `${x},${y}`).join(' ')} vectorEffect="non-scaling-stroke" />
              </svg>
              {corners.map(([x, y], index) => (
                <button
                  key={CORNER_LABELS[index]}
                  type="button"
                  className="field-crop-handle"
                  aria-label={CORNER_LABELS[index]}
                  aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
                  title={`${CORNER_LABELS[index]}: ${x}, ${y} px`}
                  aria-description={`x ${x}, y ${y}`}
                  data-x={x}
                  data-y={y}
                  style={{ left: `${(x / size.width) * 100}%`, top: `${(y / size.height) * 100}%` }}
                  disabled={saving}
                  onKeyDown={event => onKeyDown(index, event)}
                  onPointerDown={event => onPointerDown(index, event)}
                  onPointerMove={onPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                />
              ))}
            </>
          )}
        </div>
      )}
      {corners && !valid && (
        <p id={hintId} className="field-photos-error field-crop-hint">
          {INVALID_QUAD}
        </p>
      )}
      <div className="field-photo-actions">
        {error && (
          <p className="field-photos-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="field-photo-action" disabled={saving} onClick={onCancel}>
          Hủy
        </button>
        <button
          type="button"
          className="field-photo-action field-photo-action--primary"
          disabled={saving || !valid}
          aria-busy={saving}
          aria-describedby={corners && !valid ? hintId : undefined}
          onClick={() => void save()}
        >
          <Check aria-hidden="true" size={16} />
          <span>Lưu mặt tiền đã cắt</span>
        </button>
      </div>
    </div>
  );
}

export default FacadeCropEditor;
