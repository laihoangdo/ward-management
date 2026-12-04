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

/** Tabs that fetch their own scoped/paginated APIs and do not consume the full operational households/logs bundle. */
export const SELF_FETCHING_TABS: NavigationTab[] = [
  'overview',
  'households',
  'residents',
  'documents',
  'subjects',
  'facilities',
  'boarding-houses',
  'guidance',
  'subadmin-delegation',
  'settings',
];

export const requiresFullOperationalData = (tab: NavigationTab, warningModalOpen = false) =>
  !SELF_FETCHING_TABS.includes(tab) || warningModalOpen;

/** Whether the per-menu guide strip shows above a screen (overview and the full-height 3D map use the header guide button). */
export const showsGuideBanner = (tab: NavigationTab) =>
  tab !== 'overview' && tab !== 'field-3d-map' && tab !== 'bando-3d' && !RECORD_SHELL_TABS.includes(tab);

/**
 * Whether the territory line of a field officer shows above a screen. Overview, shell screens, and full-height 3D
 * maps already show the territory in the header scope pill, sidebar card, or map filters, so the line would only
 * repeat them there.
 */
export const showsTerritoryBar = (tab: NavigationTab) =>
  tab !== 'overview' && tab !== 'field-3d-map' && tab !== 'bando-3d' && !RECORD_SHELL_TABS.includes(tab);
