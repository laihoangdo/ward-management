import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// The standalone /roster page sits outside #__page-root, where the --gis-* dark tokens live; the shared shell (ui.css)
// reads those tokens, so roster.css must define them for html.dark .roster-page or the tiles and title fall back to light.
it('defines the dark --gis-* tokens the shared shell reads on the standalone roster page', () => {
  const css = readFileSync(resolve(__dirname, 'roster.css'), 'utf-8');
  const block = /html\.dark \.roster-page\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  for (const token of [
    '--gis-text',
    '--gis-surface',
    '--gis-surface-soft',
    '--gis-selected',
    '--gis-border',
    '--gis-muted',
    '--gis-accent-text',
  ])
    expect(block, token).toContain(`${token}:`);
});
