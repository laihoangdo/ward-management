import React from 'react';

export interface ListPaginationProps {
  /** Zero-based page index. */
  page: number;
  pageSize: number;
  total: number;
  /** Counted noun after the total, e.g. "đối tượng", "hộ/nhóm địa chỉ". */
  itemLabel: string;
  onPageChange: (page: number) => void;
  /** Show "Trang 2/5" instead of "Trang 2". */
  showPageCount?: boolean;
}

/** "Trang trước · Trang x/y · n mục · Trang sau" bar at the foot of the roster-style lists. */
export function ListPagination({ page, pageSize, total, itemLabel, onPageChange, showPageCount = true }: ListPaginationProps) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <div className="roster-actions roster-pagination-bar">
      <button disabled={page === 0} onClick={() => onPageChange(page - 1)}>
        Trang trước
      </button>
      <span>
        Trang {(page + 1).toLocaleString('vi-VN')}
        {showPageCount ? `/${pages.toLocaleString('vi-VN')}` : ''} · {total.toLocaleString('vi-VN')} {itemLabel}
      </span>
      <button disabled={page + 1 >= pages} onClick={() => onPageChange(page + 1)}>
        Trang sau
      </button>
    </div>
  );
}
