import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { FormField } from './FormField';
import { FormErrorSummary } from './FormErrorSummary';
import { Input } from '../ui/primitives';

afterEach(cleanup);

describe('FormField', () => {
  it('labels its control and marks required fields', () => {
    render(
      <FormField label="Ngày đưa vào quản lý" required hint="Không sau hôm nay">
        <Input type="date" />
      </FormField>,
    );
    const input = screen.getByLabelText('Ngày đưa vào quản lý *');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.getAttribute('aria-describedby')).toContain(screen.getByText('Không sau hôm nay').id);
  });

  it('marks the control invalid and points to an error line outside the label', () => {
    render(
      <FormField label="Họ tên" error="Nhập họ tên">
        <Input />
      </FormField>,
    );
    const input = screen.getByLabelText('Họ tên');
    const message = screen.getByText('Nhập họ tên');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain(message.id);
    expect(message.closest('label')).toBeNull();
  });

  it('keeps an id given to the control', () => {
    render(
      <FormField label="Ghi chú">
        <Input id="subject-notes" />
      </FormField>,
    );
    expect(screen.getByLabelText('Ghi chú').id).toBe('subject-notes');
  });
});

describe('FormErrorSummary', () => {
  it('renders nothing without errors', () => {
    const { container } = render(<FormErrorSummary errors={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('takes focus when errors appear and links each one to its field', () => {
    const { rerender } = render(<FormErrorSummary errors={[]} />);
    rerender(<FormErrorSummary errors={[{ field: 'managedFrom', message: 'Nhập ngày đưa vào quản lý' }]} />);
    const summary = screen.getByRole('alert');
    expect(document.activeElement).toBe(summary);
    expect(summary.textContent).toContain('Cần sửa trước khi lưu');
    expect(screen.getByRole('link', { name: 'Nhập ngày đưa vào quản lý' }).getAttribute('href')).toBe('#managedFrom');
  });
});
