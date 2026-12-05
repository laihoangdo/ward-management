import React from 'react';
import { cn } from '../../lib/cn';

/** Static placeholder block (no shimmer animation). */
export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden="true" className={cn('rounded-md bg-muted', className)} />
);
