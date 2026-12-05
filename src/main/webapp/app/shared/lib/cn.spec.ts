import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('merges conflicting Tailwind classes, last wins', () => {
    expect(cn('px-2 h-10', false && 'x', 'px-4')).toBe('h-10 px-4');
  });
});
