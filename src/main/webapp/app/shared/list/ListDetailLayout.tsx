import React from 'react';
import { DetailDrawer, DetailPane, useWideScreen } from '../ui';

/** The record shown beside (desktop) or over (tablet/phone) the list. */
export interface ListDetail {
  /** Record id: focus returns to the pane when it changes. */
  key: React.Key;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  body: React.ReactNode;
}

export interface ListDetailLayoutProps {
  /** Accessible name of the list column, e.g. "Danh sách đối tượng". */
  listLabel: string;
  detail: ListDetail | null;
  onClose: () => void;
  closeLabel?: string;
  /** List content (filters, table, pagination). */
  children: React.ReactNode;
}

/**
 * List + detail workspace used by Quản lý đối tượng, Cơ sở kinh doanh and Quản lý nhà trọ.
 * Desktop (≥ 1024px): list and detail side by side, like Danh sách hộ dân. Tablet/phone: the list scrolls with the page and
 * the detail opens in a {@link DetailDrawer}.
 */
export function ListDetailLayout({ listLabel, detail, onClose, closeLabel = 'Đóng chi tiết', children }: ListDetailLayoutProps) {
  const wide = useWideScreen();
  return (
    <div className={`roster-workspace${wide ? '' : ' roster-workspace--drawer'}${wide && detail ? ' has-selection' : ''}`}>
      <div className="roster-list-pane" aria-label={listLabel}>
        {children}
      </div>
      {wide && detail && (
        <DetailPane
          recordKey={detail.key}
          title={detail.title}
          subtitle={detail.subtitle}
          badge={detail.badge}
          onClose={onClose}
          closeLabel={closeLabel}
        >
          {detail.body}
        </DetailPane>
      )}
      {!wide && (
        <DetailDrawer
          open={Boolean(detail)}
          mode="modal"
          onClose={onClose}
          title={detail?.title ?? ''}
          subtitle={detail?.subtitle}
          badge={detail?.badge}
          closeLabel={closeLabel}
          className="roster-detail-drawer"
        >
          {detail?.body}
        </DetailDrawer>
      )}
    </div>
  );
}
