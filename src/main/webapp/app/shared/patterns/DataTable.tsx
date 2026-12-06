import React from 'react';
import { type Cell, type ColumnDef, flexRender, getCoreRowModel, type Row, useReactTable } from '@tanstack/react-table';
import { cn } from '../lib/cn';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { Alert, Button, Skeleton } from '../ui/primitives';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- generic parameters are fixed by TanStack
  interface ColumnMeta<TData, TValue> {
    /** Place on phone cards: title (opens the row), meta (beside the title), badge (status line), hidden. Default: labelled line. */
    mobile?: 'title' | 'meta' | 'badge' | 'hidden';
    /** 'low' columns are hidden below 1024px (their values stay on phone cards). */
    priority?: 'low';
    align?: 'end';
    /** Label on phone cards when the header is not plain text. */
    label?: string;
    /** Text repeated under the title on tablets (640–1023px) while this low-priority column is hidden; null to skip. */
    tablet?: (row: TData) => string | null | undefined | false;
  }
}

export interface DataTableProps<T> {
  /** Accessible name of the table or card list. */
  label: string;
  columns: ColumnDef<T, any>[];
  rows: T[];
  getRowId: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Shown when there are no rows and nothing is loading. */
  empty?: React.ReactNode;
  selectedId?: string | null;
  onRowClick?: (row: T) => void;
  className?: string;
}

const headerText = <T,>(cell: Cell<T, unknown>) => {
  const { header, meta } = cell.column.columnDef;
  return meta?.label ?? (typeof header === 'string' ? header : cell.column.id);
};

/**
 * Server-paged list: a table from 640px up, a card per row below (every column except `hidden` stays visible with its
 * label, so nothing scrolls sideways). Loading, error (rows kept, "Thử lại") and empty states are built in.
 */
export function DataTable<T>({
  label,
  columns,
  rows,
  getRowId,
  loading = false,
  error = null,
  onRetry,
  empty,
  selectedId = null,
  onRowClick,
  className,
}: DataTableProps<T>) {
  const phone = useMediaQuery(PHONE_QUERY);
  const table = useReactTable({ data: rows, columns, getRowId, getCoreRowModel: getCoreRowModel(), manualPagination: true });
  const tableRows = table.getRowModel().rows;

  const tabletLine = (row: Row<T>) => {
    const parts = columns
      .map(column => column.meta?.tablet?.(row.original))
      .filter((part): part is string => typeof part === 'string' && part !== '');
    if (parts.length === 0) return null;
    return (
      <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground lg:hidden">
        {parts.map(part => (
          <span key={part}>{part}</span>
        ))}
      </div>
    );
  };

  const titleCell = (cell: Cell<T, unknown>, row: Row<T>) => {
    const content = flexRender(cell.column.columnDef.cell, cell.getContext());
    if (!onRowClick) return content;
    return (
      <button
        type="button"
        data-ui=""
        className="cursor-pointer border-0 bg-transparent p-0 text-left font-semibold text-primary underline-offset-4 hover:underline"
        onClick={event => {
          event.stopPropagation();
          onRowClick(row.original);
        }}
      >
        {content}
      </button>
    );
  };

  const errorBox = error ? (
    <Alert
      tone="danger"
      action={
        onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Thử lại
          </Button>
        ) : undefined
      }
    >
      {error}
    </Alert>
  ) : null;

  const firstLoad = loading && rows.length === 0;
  const loadingBox = firstLoad ? (
    <div role="status" className="flex flex-col gap-2 p-3">
      <span className="sr-only">Đang tải…</span>
      {[0, 1, 2, 3, 4].map(i => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  ) : null;
  const emptyBox = !loading && rows.length === 0 && empty ? <div className="p-4 text-sm text-muted-foreground">{empty}</div> : null;

  if (phone) {
    return (
      <div className={cn('flex flex-col gap-2', className)}>
        {errorBox}
        {loadingBox}
        {emptyBox}
        {rows.length > 0 && (
          <ul aria-label={label} className="m-0 list-none rounded-lg border border-border bg-card p-0">
            {tableRows.map(row => {
              const cells = row.getVisibleCells();
              const place = (cell: Cell<T, unknown>) => cell.column.columnDef.meta?.mobile;
              return (
                <li
                  key={row.id}
                  aria-current={row.id === selectedId ? 'true' : undefined}
                  className={cn(
                    'flex flex-col gap-1 border-b border-border px-3.5 py-3 last:border-b-0',
                    row.id === selectedId && 'bg-accent',
                  )}
                >
                  <div className="flex items-baseline gap-2 text-base">
                    {cells
                      .filter(c => place(c) === 'title')
                      .map(c => (
                        <span key={c.id} className="min-w-0 flex-1">
                          {titleCell(c, row)}
                        </span>
                      ))}
                    {cells
                      .filter(c => place(c) === 'meta')
                      .map(c => (
                        <span key={c.id} className="text-xs text-muted-foreground">
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </span>
                      ))}
                  </div>
                  <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                    {cells
                      .filter(c => place(c) === undefined)
                      .map(c => (
                        <React.Fragment key={c.id}>
                          <dt className="text-muted-foreground">{headerText(c)}</dt>
                          <dd className="m-0 min-w-0 break-words">{flexRender(c.column.columnDef.cell, c.getContext())}</dd>
                        </React.Fragment>
                      ))}
                  </dl>
                  {cells
                    .filter(c => place(c) === 'badge')
                    .map(c => (
                      <div key={c.id} className="flex flex-wrap gap-1">
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </div>
                    ))}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {errorBox}
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{label}</caption>
          <thead>
            {table.getHeaderGroups().map(group => (
              <tr key={group.id}>
                {group.headers.map(header => {
                  const meta = header.column.columnDef.meta;
                  return (
                    <th
                      data-ui=""
                      key={header.id}
                      scope="col"
                      data-priority={meta?.priority}
                      className={cn(
                        'h-10 border-b border-border px-3 text-left align-middle font-medium whitespace-nowrap text-muted-foreground',
                        meta?.priority === 'low' && 'hidden lg:table-cell',
                        meta?.align === 'end' && 'text-right',
                      )}
                    >
                      {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {tableRows.map(row => (
              <tr
                key={row.id}
                aria-selected={onRowClick ? row.id === selectedId : undefined}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                className={cn(
                  'border-b border-border last:border-b-0',
                  onRowClick && 'cursor-pointer hover:bg-muted',
                  row.id === selectedId && 'bg-accent hover:bg-accent',
                )}
              >
                {row.getVisibleCells().map(cell => {
                  const meta = cell.column.columnDef.meta;
                  return (
                    <td
                      data-ui=""
                      key={cell.id}
                      data-priority={meta?.priority}
                      className={cn(
                        'px-3 py-2 align-middle',
                        meta?.priority === 'low' && 'hidden lg:table-cell',
                        meta?.align === 'end' && 'text-right tabular-nums',
                      )}
                    >
                      {meta?.mobile === 'title' ? (
                        <>
                          {titleCell(cell, row)}
                          {tabletLine(row)}
                        </>
                      ) : (
                        flexRender(cell.column.columnDef.cell, cell.getContext())
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {loadingBox}
        {emptyBox}
      </div>
    </div>
  );
}
