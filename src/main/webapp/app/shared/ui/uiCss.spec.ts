import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = fs
  .readFileSync(path.resolve(__dirname, 'ui.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\r\n/g, '\n');

/** Full selector lists of the rules outside any at-rule. */
function topLevelSelectors(text: string): string[] {
  const selectors: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const head = text.slice(start, i).trim();
      if (depth === 0 && !head.startsWith('@')) selectors.push(head.replace(/\s+/g, ' '));
      depth++;
      start = i + 1;
    } else if (ch === '}') {
      depth--;
      start = i + 1;
    } else if (ch === ';' && depth === 0) {
      start = i + 1;
    }
  }
  return selectors;
}

describe('ui.css', () => {
  it('declares each top-level rule once (no duplicated blocks after edits)', () => {
    const selectors = topLevelSelectors(css);
    expect(selectors.length).toBeGreaterThan(50);
    const repeated = selectors.filter((selector, index) => selectors.indexOf(selector) !== index);
    expect(repeated).toEqual([]);
  });
});
