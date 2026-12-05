import React, { useId } from 'react';
import { cn } from '../lib/cn';
import { Label } from '../ui/primitives';

export interface FormFieldProps {
  label: string;
  required?: boolean;
  /** Error message; marks the control invalid. */
  error?: string;
  hint?: React.ReactNode;
  className?: string;
  /** One control (Input, Textarea, NativeSelect…); it receives id, aria-invalid and aria-describedby. */
  children: React.ReactElement<Record<string, unknown>>;
}

/** Label + control + hint + error line. The error sits outside the label and is linked with aria-describedby. */
export function FormField({ label, required = false, error, hint, className, children }: FormFieldProps) {
  const generatedId = useId();
  const id = (children.props.id as string | undefined) ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [children.props['aria-describedby'], hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  // eslint-disable-next-line @eslint-react/no-clone-element -- the field owns id and aria wiring of its single control
  const control = React.cloneElement(children, {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
    'aria-required': required || undefined,
  });
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </Label>
      {control}
      {hint ? (
        <p id={hintId} className="m-0 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="m-0 text-xs font-medium text-status-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
