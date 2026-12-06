import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// The standalone /roster page sits outside #__page-root, where the --gis-* dark tokens live; the shared shell (ui.css)
// reads those tokens, so roster.css must define them for html.dark .roster-page or the tiles and title fall back to light.
it('defines the dark --gis-* tokens the shared shell reads on the standalone roster page', () => {
  const css =
    readFileSync(resolve(__dirname, '../shared/list/listPage.css'), 'utf-8') + readFileSync(resolve(__dirname, 'roster.css'), 'utf-8');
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

it('keeps >=44px touch targets on coarse pointers and resets pre/fieldset/legend inside DetailDrawer portals', () => {
  const rosterCss =
    readFileSync(resolve(__dirname, '../shared/list/listPage.css'), 'utf-8') + readFileSync(resolve(__dirname, 'roster.css'), 'utf-8');
  const exportCss = readFileSync(resolve(__dirname, 'residentExport.css'), 'utf-8');

  expect(exportCss).toMatch(
    /@media \(pointer: coarse\)[\s\S]*?\.ui-dialog\.roster-export-dialog label\.roster-check[\s\S]*?\.ui-dialog\.roster-export-dialog \.roster-export-checks label\.roster-check[\s\S]*?min-height:\s*44px/,
  );
  expect(exportCss).toMatch(
    /@media \(pointer: coarse\)[\s\S]*?\.ui-dialog\.roster-export-dialog \.roster-export-columns summary[\s\S]*?min-height:\s*44px/,
  );

  expect(rosterCss).toMatch(
    /@media \(pointer: coarse\)[\s\S]*?\.ui-dialog\.roster-entry-dialog label:not\(\[data-ui\]\)\.roster-check[\s\S]*?\.ui-drawer\.roster-detail-drawer label:not\(\[data-ui\]\)\.roster-check[\s\S]*?min-height:\s*44px/,
  );
  expect(rosterCss).toMatch(
    /@media \(pointer: coarse\)[\s\S]*?\.ui-drawer\.roster-detail-drawer details > summary[\s\S]*?min-height:\s*44px/,
  );

  expect(rosterCss).toMatch(/\.roster-detail-drawer pre\s*\{[^}]*white-space:\s*pre-wrap;[^}]*overflow-wrap:\s*anywhere;/);
  expect(rosterCss).toMatch(/\.roster-detail-drawer fieldset\s*\{[^}]*min-width:\s*0;[^}]*border:\s*0;/);
  expect(rosterCss).toMatch(/\.roster-detail-drawer legend\s*\{[^}]*float:\s*none;[^}]*width:\s*auto;/);
});
