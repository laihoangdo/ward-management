import React from 'react';
import { heightSourceColor } from '../utils/buildingTheme';

/** Plain-language origin of a building's height: the satellite estimate, an officer's confirmation, or nothing measured. */
export function heightSourceLabel(source?: string): string {
  if (source === 'google-2.5d-2023') return 'Ước tính từ vệ tinh (Google, 2023)';
  if (source === 'manual') return 'Cán bộ đã xác minh';
  return 'Chưa có số liệu';
}

/** The dot matches the "Nguồn chiều cao" map colour, so the panel and the legend read the same way. */
export default function HeightSourceBadge({ source }: { source?: string }) {
  return (
    <span className="field-height-source">
      <i style={{ background: heightSourceColor(source) }} aria-hidden="true" />
      {heightSourceLabel(source)}
    </span>
  );
}
