import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('merges conflicting Tailwind classes, last wins', () => {
    const hidden = false;
    expect(cn('px-2 h-10', hidden && 'x', 'px-4')).toBe('h-10 px-4');
  });
});
