import React from 'react';
import { cn } from '../../lib/cn';
import type { Tone } from './badge';

const toneClass: Record<Tone, string> = {
  neutral: 'border-status-neutral-line bg-status-neutral-soft',
  ok: 'border-status-ok-line bg-status-ok-soft',
  warning: 'border-status-warning-line bg-status-warning-soft',
  danger: 'border-status-danger-line bg-status-danger-soft',
  info: 'border-status-info-line bg-status-info-soft',
};

export interface AlertProps {
  tone?: Tone;
  title?: React.ReactNode;
  /** Button shown at the end, e.g. "Thử lại". */
  action?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

/** Inline message; warnings and errors are announced immediately (role alert), others politely (role status). */
export const Alert = ({ tone = 'neutral', title, action, className, children }: AlertProps) => (
  <div
    role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
    className={cn('flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5 text-sm text-foreground', toneClass[tone], className)}
  >
    <div className="flex min-w-0 flex-1 flex-col">
      {title !== undefined && <strong className="font-semibold">{title}</strong>}
      {children !== undefined && <span>{children}</span>}
    </div>
    {action}
  </div>
);
