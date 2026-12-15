import React, { useState } from 'react';
import { Crop } from 'lucide-react';
import { buildingPhotoService } from '../services/buildingPhotoService';
import { ResponsiveDialog } from '../../shared/ui';
import type { BuildingPhotoViewerContext } from './BuildingPhotoStrip';
import { FacadeCropEditor } from './FacadeCropEditor';

export interface FacadeCropActionProps extends Pick<BuildingPhotoViewerContext, 'buildingId' | 'photo' | 'replacePhoto'> {
  portalContainer?: Element | null;
}

/** "Cắt thẳng mặt tiền" in the viewer of a building photo (managers only): opens the 4-corner editor, saves the result. */
export function FacadeCropAction({ buildingId, photo, replacePhoto, portalContainer }: FacadeCropActionProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (dataUrl: string) => {
    setSaving(true);
    try {
      const updated = await buildingPhotoService.saveRectified(buildingId, photo.id, dataUrl);
      replacePhoto({ ...photo, ...updated, hasRectified: true });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {photo.hasRectified && <span className="field-photo-confirm">Đã có ảnh mặt tiền cắt thẳng</span>}
      <button type="button" className="field-photo-action" onClick={() => setOpen(true)}>
        <Crop aria-hidden="true" size={16} />
        <span>Cắt thẳng mặt tiền</span>
      </button>
      <ResponsiveDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Cắt thẳng mặt tiền"
        size="lg"
        preventClose={saving}
        closeDisabled={saving}
        portalContainer={portalContainer}
        className="field-photo-viewer"
      >
        <FacadeCropEditor
          imageUrl={buildingPhotoService.contentUrl(buildingId, photo.id, 'full')}
          onSave={save}
          onCancel={() => setOpen(false)}
        />
      </ResponsiveDialog>
    </>
  );
}

export default FacadeCropAction;
