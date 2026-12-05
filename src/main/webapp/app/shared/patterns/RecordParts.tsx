import React from 'react';
import { cn } from '../lib/cn';

/** Two-column list of labelled facts on a record (one column on phones). */
export const FactList = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <dl className={cn('m-0 grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2', className)}>{children}</dl>
);

export const Fact = ({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) => (
  <div className={wide ? 'sm:col-span-2' : undefined}>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="m-0 break-words">{children}</dd>
  </div>
);

export interface RecordSectionProps {
  title: string;
  /** Shown as "Title (n)". */
  count?: number;
  /** Text when the section has nothing to list. */
  empty?: string;
  defaultOpen?: boolean;
  children?: React.ReactNode;
}

/** Collapsible section of a record (open by default). */
export function RecordSection({ title, count, empty, defaultOpen = true, children }: RecordSectionProps) {
  const isEmpty = count === 0;
  return (
    <details open={defaultOpen} className="rounded-lg border border-border bg-card text-sm">
      <summary className="cursor-pointer px-3 py-2.5 font-semibold">
        {title}
        {count !== undefined ? ` (${count})` : ''}
      </summary>
      <div className="flex flex-col gap-2 border-t border-border px-3 py-2">
        {isEmpty && empty ? <p className="m-0 text-muted-foreground">{empty}</p> : null}
        {children}
      </div>
    </details>
  );
}

/** List wrapper for RecordItem rows. */
export const RecordList = ({ children }: { children: React.ReactNode }) => (
  <ul className="m-0 flex list-none flex-col gap-2 p-0">{children}</ul>
);

export interface RecordItemProps {
  title: React.ReactNode;
  badges?: React.ReactNode;
  /** Joined with " · "; empty parts are skipped. */
  meta?: (string | number | false | null | undefined)[];
  action?: React.ReactNode;
  children?: React.ReactNode;
}

/** One entry of a record section: title with badges, a meta line, extra text and an optional action. */
export function RecordItem({ title, badges, meta, action, children }: RecordItemProps) {
  const metaText = (meta ?? []).filter(part => part !== null && part !== undefined && part !== false && part !== '').join(' · ');
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-border px-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          {badges}
          <strong className="font-semibold">{title}</strong>
        </span>
        {metaText ? <span className="text-xs text-muted-foreground">{metaText}</span> : null}
        {children}
      </div>
      {action}
    </li>
  );
}
