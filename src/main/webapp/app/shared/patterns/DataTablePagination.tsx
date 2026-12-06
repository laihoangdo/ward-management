import React, { useId } from 'react';
import { Button, Label, NativeSelect } from '../ui/primitives';
import { cn } from '../lib/cn';

export interface DataTablePaginationProps {
  /** Zero-based page index. */
  page: number;
  pageSize: number;
  total: number;
  /** Counted noun after the total, e.g. "đối tượng". */
  itemLabel: string;
  onPageChange: (page: number) => void;
  /** Page sizes to choose from; shown only together with onPageSizeChange. */
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
  className?: string;
}

const vi = (n: number) => n.toLocaleString('vi-VN');

/** "Trang trước · Trang x/y · n mục · Trang sau" under a paged list, with an optional page size choice. */
export function DataTablePagination({
  page,
  pageSize,
  total,
  itemLabel,
  onPageChange,
  pageSizeOptions,
  onPageSizeChange,
  className,
}: DataTablePaginationProps) {
  const sizeId = useId();
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <nav aria-label="Phân trang" className={cn('flex flex-wrap items-center justify-between gap-2 py-2 text-sm', className)}>
      <Button variant="outline" size="sm" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
        Trang trước
      </Button>
      <span className="flex flex-wrap items-center gap-2 text-muted-foreground tabular-nums">
        Trang {vi(page + 1)}/{vi(pages)} · {vi(total)} {itemLabel}
        {pageSizeOptions && onPageSizeChange && (
          <span className="flex items-center gap-1.5">
            <Label htmlFor={sizeId} className="font-normal text-muted-foreground">
              Số dòng mỗi trang
            </Label>
            <NativeSelect
              id={sizeId}
              className="h-9 w-20"
              value={String(pageSize)}
              onChange={e => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map(size => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </NativeSelect>
          </span>
        )}
      </span>
      <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => onPageChange(page + 1)}>
        Trang sau
      </Button>
    </nav>
  );
}
