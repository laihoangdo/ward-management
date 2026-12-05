import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { statusOf } from './registry';
import { StatusBadge } from '../patterns/StatusBadge';
import { StatusPill } from '../ui/StatusPill';

afterEach(cleanup);

describe('status registry', () => {
  it('gives the label and tone of a known value', () => {
    expect(statusOf('subjectDue', 'SUMMON_OVERDUE')).toEqual({ label: 'Quá hạn gọi hỏi', tone: 'danger' });
    expect(statusOf('subjectDue', 'MANAGEMENT_DUE')).toEqual({ label: 'Sắp hết hạn quản lý', tone: 'warning' });
  });

  it('returns null for an unknown kind or value', () => {
    expect(statusOf('subjectDue', 'NOPE')).toBeNull();
    expect(statusOf('nope', 'ENDED')).toBeNull();
  });

  it('StatusBadge renders the registered label in its tone and nothing for unknown values', () => {
    const { container } = render(
      <>
        <StatusBadge kind="subjectDue" value="ENDED" />
        <StatusBadge kind="subjectDue" value="NOPE" />
      </>,
    );
    expect(screen.getByText('Đã kết thúc').className).toContain('text-status-neutral');
    expect(container.querySelectorAll('span.inline-flex')).toHaveLength(1);
  });

  it('StatusPill keeps its text and takes the badge colours of its tone', () => {
    render(<StatusPill tone="warning">Sắp hết hạn</StatusPill>);
    expect(screen.getByText('Sắp hết hạn').className).toContain('text-status-warning');
  });
});
