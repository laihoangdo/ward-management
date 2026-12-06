import React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';
import { fieldClass } from './input';

/** Native <select> (best on phones) with the shared field look and a chevron. */
export const NativeSelect = ({ className, children, ...props }: React.ComponentProps<'select'>) => (
  <span className="relative inline-flex w-full min-w-0">
    <select data-ui="" className={cn(fieldClass, 'h-10 appearance-none pr-9', className)} {...props}>
      {children}
    </select>
    <ChevronDown
      aria-hidden="true"
      size={16}
      className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
    />
  </span>
);
