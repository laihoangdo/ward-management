import React from 'react';
import { DataTablePagination } from '../../shared/patterns/DataTablePagination';

export interface PaginationProps {
  /** One-based page number. */
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  className?: string;
}

/** One-based adapter over the shared DataTablePagination, kept for the GIS screens that count pages from 1. */
export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [12, 24, 48, 96],
  itemLabel = 'bản ghi',
  className,
}) => {
  const pages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)));
  const page = Math.min(Math.max(1, currentPage), pages) - 1;
  return (
    <div className={className}>
      <DataTablePagination
        page={page}
        pageSize={pageSize}
        total={totalItems}
        itemLabel={itemLabel}
        onPageChange={next => onPageChange(next + 1)}
        pageSizeOptions={onPageSizeChange ? pageSizeOptions : undefined}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
};

export default Pagination;
