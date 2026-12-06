import React from 'react';
import { cn } from '../../lib/cn';

/** Shared look of text-like controls: 40px, 44px and 16px text on touch screens. */
export const fieldClass =
  'w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:bg-muted aria-invalid:border-status-danger pointer-coarse:min-h-11 pointer-coarse:text-base';

export const Input = ({ className, ...props }: React.ComponentProps<'input'>) => (
  <input data-ui="" className={cn(fieldClass, 'h-10', className)} {...props} />
);
