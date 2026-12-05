import React, { useEffect, useRef } from 'react';

export interface FormError {
  /** id of the field the message is about. */
  field: string;
  message: string;
}

/**
 * Vietnamese error list at the top of a form. Takes focus when errors appear so keyboard and screen-reader users land on
 * it; each message links to its field.
 */
export function FormErrorSummary({ errors, title = 'Cần sửa trước khi lưu' }: { errors: FormError[]; title?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const hadErrorsRef = useRef(false);
  useEffect(() => {
    if (errors.length > 0 && !hadErrorsRef.current) ref.current?.focus();
    hadErrorsRef.current = errors.length > 0;
  }, [errors]);
  if (errors.length === 0) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-lg border border-status-danger-line bg-status-danger-soft px-3 py-2.5 text-sm text-foreground"
    >
      <strong className="font-semibold">{title}</strong>
      <ul className="m-0 mt-1 list-disc pl-5">
        {errors.map(error => (
          <li key={`${error.field}:${error.message}`}>
            <a href={`#${error.field}`} className="text-status-danger underline">
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
