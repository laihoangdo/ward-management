import React from 'react';
import { cn } from '../../lib/cn';
import { fieldClass } from './input';

export const Textarea = ({ className, ...props }: React.ComponentProps<'textarea'>) => (
  <textarea data-ui="" className={cn(fieldClass, 'min-h-20 py-2', className)} {...props} />
);
