import type { NavigationTab } from '../types';

/** Screens built on the shared page shell (`app/shared/ui`): their guide lives behind the header "?" button. */
export const RECORD_SHELL_TABS: NavigationTab[] = [
  'households',
  'residents',
  'subjects',
  'facilities',
  'boarding-houses',
  'documents',
  'guidance',
  'areas',
  'logs',
  'settings',
  'subadmin-delegation',
  'superadmin-hub',
];

/** Whether the per-menu guide strip shows above a screen (the full-height 3D map uses the header guide button). */
export const showsGuideBanner = (tab: NavigationTab) => tab !== 'field-3d-map' && tab !== 'bando-3d' && !RECORD_SHELL_TABS.includes(tab);

/**
 * Whether the territory line of a field officer shows above a screen. Shell screens already name the hamlet in their page
 * header and the sidebar card names the role, so the line would only repeat them there.
 */
export const showsTerritoryBar = (tab: NavigationTab) => !RECORD_SHELL_TABS.includes(tab);
