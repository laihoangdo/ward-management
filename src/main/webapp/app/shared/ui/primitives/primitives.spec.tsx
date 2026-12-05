import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Alert, Badge, Button, Checkbox, Input, Label, NativeSelect, Skeleton, Textarea } from './index';

afterEach(cleanup);

describe('Button', () => {
  it('defaults to type="button" and the 40px height', () => {
    render(<Button>Lưu</Button>);
    const button = screen.getByRole('button', { name: 'Lưu' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.className).toContain('h-10');
    expect(button.className).toContain('pointer-coarse:min-h-11');
  });

  it('has a square icon size and renders its child element with asChild', () => {
    render(
      <>
        <Button size="icon" aria-label="Đóng">
          x
        </Button>
        <Button asChild variant="link">
          <a href="/x">Mở</a>
        </Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Đóng' }).className).toContain('size-10');
    expect(screen.getByRole('link', { name: 'Mở' }).tagName).toBe('A');
  });
});

describe('Form controls', () => {
  it('wires labels to input, textarea and native select, with 16px text on touch', () => {
    render(
      <>
        <Label htmlFor="a">Họ tên</Label>
        <Input id="a" />
        <Label htmlFor="b">Ghi chú</Label>
        <Textarea id="b" />
        <Label htmlFor="c">Trạng thái</Label>
        <NativeSelect id="c" defaultValue="ENDED">
          <option value="ACTIVE">Đang quản lý</option>
          <option value="ENDED">Đã kết thúc</option>
        </NativeSelect>
      </>,
    );
    expect(screen.getByLabelText('Họ tên').className).toContain('pointer-coarse:text-base');
    expect(screen.getByLabelText('Ghi chú').tagName).toBe('TEXTAREA');
    expect((screen.getByLabelText('Trạng thái') as HTMLSelectElement).value).toBe('ENDED');
  });

  it('Checkbox toggles aria-checked and reports the new value', () => {
    const onCheckedChange = vi.fn();
    render(<Checkbox aria-label="Chủ hộ" onCheckedChange={onCheckedChange} />);
    const box = screen.getByRole('checkbox', { name: 'Chủ hộ' });
    expect(box.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(box);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(box.getAttribute('aria-checked')).toBe('true');
  });
});

describe('Badge, Alert, Skeleton', () => {
  it('colours a badge from its tone and keeps the text', () => {
    render(
      <Badge tone="warning" dot>
        Sắp hết hạn
      </Badge>,
    );
    const badge = screen.getByText('Sắp hết hạn');
    expect(badge.className).toContain('text-status-warning');
    expect(badge.className).toContain('bg-status-warning-soft');
  });

  it('announces danger alerts and keeps neutral ones polite', () => {
    render(
      <>
        <Alert tone="danger" title="Không tải được">
          Lỗi mạng
        </Alert>
        <Alert tone="info">Đã lưu</Alert>
      </>,
    );
    expect(screen.getByRole('alert').textContent).toContain('Không tải được');
    expect(screen.getByRole('status').textContent).toContain('Đã lưu');
  });

  it('hides the skeleton from assistive technology', () => {
    const { container } = render(<Skeleton className="h-4" />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
