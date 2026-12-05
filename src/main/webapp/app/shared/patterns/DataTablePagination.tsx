import React from 'react';
import { Button } from '../ui/primitives';

export interface DataTablePaginationProps {
  /** Zero-based page index. */
  page: number;
  pageSize: number;
  total: number;
  /** Counted noun after the total, e.g. "đối tượng". */
  itemLabel: string;
  onPageChange: (page: number) => void;
}

const vi = (n: number) => n.toLocaleString('vi-VN');

/** "Trang trước · Trang x/y · n mục · Trang sau" under a server-paged list. */
export function DataTablePagination({ page, pageSize, total, itemLabel, onPageChange }: DataTablePaginationProps) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <Button variant="outline" size="sm" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
        Trang trước
      </Button>
      <span className="text-muted-foreground tabular-nums">
        Trang {vi(page + 1)}/{vi(pages)} · {vi(total)} {itemLabel}
      </span>
      <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => onPageChange(page + 1)}>
        Trang sau
      </Button>
    </nav>
  );
}
