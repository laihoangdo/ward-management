import { describe, expect, it } from 'vitest';
import { RECORD_SHELL_TABS, showsGuideBanner, showsTerritoryBar } from './recordShellTabs';

describe('showsGuideBanner', () => {
  it('hides the per-menu guide strip on screens that use the shared page shell', () => {
    for (const tab of RECORD_SHELL_TABS) expect(showsGuideBanner(tab)).toBe(false);
    expect(RECORD_SHELL_TABS).toContain('households');
    expect(RECORD_SHELL_TABS).toContain('superadmin-hub');
  });

  it('keeps the banner only on the 2D area map, hiding it on overview and full-height 3D maps', () => {
    expect(showsGuideBanner('overview')).toBe(false);
    expect(showsGuideBanner('area-map')).toBe(true);
    expect(showsGuideBanner('field-3d-map')).toBe(false);
    expect(showsGuideBanner('bando-3d')).toBe(false);
  });
});

describe('showsTerritoryBar', () => {
  it('leaves the territory line to the header scope pill and sidebar on overview and shell screens', () => {
    expect(showsTerritoryBar('overview')).toBe(false);
    expect(showsTerritoryBar('households')).toBe(false);
    expect(showsTerritoryBar('boarding-houses')).toBe(false);
  });

  it('keeps it on the maps', () => {
    expect(showsTerritoryBar('area-map')).toBe(true);
    expect(showsTerritoryBar('field-3d-map')).toBe(true);
  });
});
