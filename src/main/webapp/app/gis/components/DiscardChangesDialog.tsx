import React from 'react';
import { ResponsiveDialog } from '../../shared/ui';
import { Button } from '../../shared/ui/primitives';

/** Asks before closing a form with unsaved changes; "Tiếp tục chỉnh sửa" is the safe default (focused, Escape). */
export function DiscardChangesDialog({ open, onContinue, onDiscard }: { open: boolean; onContinue: () => void; onDiscard: () => void }) {
  return (
    <ResponsiveDialog
      open={open}
      onClose={onContinue}
      role="alertdialog"
      size="sm"
      title="Bạn có thay đổi chưa lưu"
      description="Tiếp tục chỉnh sửa để giữ nội dung, hoặc bỏ thay đổi để đóng biểu mẫu."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" className="border-status-danger-line text-status-danger" onClick={onDiscard}>
            Bỏ thay đổi
          </Button>
          <Button autoFocus onClick={onContinue}>
            Tiếp tục chỉnh sửa
          </Button>
        </div>
      }
    >
      {null}
    </ResponsiveDialog>
  );
}
