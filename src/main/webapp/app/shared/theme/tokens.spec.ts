import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = fs.readFileSync(path.resolve(__dirname, 'tokens.css'), 'utf8');
const gisCss = fs.readFileSync(path.resolve(__dirname, '../../gis/index.css'), 'utf8');

describe('design tokens', () => {
  it('declares light tokens on :root and dark tokens on html.dark so portaled overlays get them', () => {
    expect(css).toMatch(/:root\s*{[^}]*--primary:\s*#1c4e3a/);
    expect(css).toMatch(/html\.dark\s*{[^}]*--background:\s*#0b1520/);
    expect(css).toMatch(/@theme inline\s*{[^}]*--color-primary:\s*var\(--primary\)/);
  });

  it('gives every status tone a text, soft background and line colour in light and dark', () => {
    for (const tone of ['ok', 'warning', 'danger', 'info', 'neutral']) {
      expect(css.match(new RegExp(`--status-${tone}:`, 'g'))).toHaveLength(2);
      expect(css.match(new RegExp(`--status-${tone}-soft:`, 'g'))).toHaveLength(2);
      expect(css.match(new RegExp(`--status-${tone}-line:`, 'g'))).toHaveLength(2);
      expect(css).toContain(`--color-status-${tone}-soft: var(--status-${tone}-soft)`);
    }
  });

  it('aliases the legacy --gis-* names on :root and html.dark so portaled legacy markup follows the theme', () => {
    for (const name of [
      'surface',
      'surface-soft',
      'background',
      'border',
      'control-border',
      'text',
      'muted',
      'primary',
      'selected',
      'on-selected',
      'focus',
    ]) {
      expect(css).toMatch(new RegExp(String.raw`:root\s*\{[^}]*--gis-${name}:`));
    }
    expect(css).toMatch(/html\.dark\s*\{[^}]*--gis-accent-text:\s*#a7dfbd/);
  });

  it('is imported by the Tailwind entry right after tailwindcss', () => {
    expect(gisCss).toMatch(/@import 'tailwindcss';\s*@import '\.\.\/shared\/theme\/tokens\.css';/);
  });
});
