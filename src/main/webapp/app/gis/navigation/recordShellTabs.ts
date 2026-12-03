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

/** Whether the per-menu guide strip shows above a screen (overview and the full-height 3D map use the header guide button). */
export const showsGuideBanner = (tab: NavigationTab) =>
  tab !== 'overview' && tab !== 'field-3d-map' && tab !== 'bando-3d' && !RECORD_SHELL_TABS.includes(tab);

/**
 * Whether the territory line of a field officer shows above a screen. Overview and shell screens already show the
 * territory in the header scope pill, page header and sidebar card, so the line would only repeat them there.
 */
export const showsTerritoryBar = (tab: NavigationTab) => tab !== 'overview' && !RECORD_SHELL_TABS.includes(tab);
