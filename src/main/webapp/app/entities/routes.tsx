import React, { Suspense } from 'react';
import { Route } from 'react-router';

import ErrorBoundaryRoutes from 'app/shared/error/error-boundary-routes';
import PageNotFound from 'app/shared/error/page-not-found';

import AreaZone from './area-zone';
import DocumentRecord from './document-record';
import PatrolLog from './patrol-log';
import SecurityAlert from './security-alert';
/* jhipster-needle-add-route-import - JHipster will add routes here */

// Lazy: the roster carries its own map pane (MapLibre); a static import put the map renderer in the startup download.
const RosterPage = React.lazy(() => import('app/roster/RosterPage'));
const rosterLoading = <p role="status">Đang tải hồ sơ dân cư…</p>;

export default () => {
  return (
    <div>
      <ErrorBoundaryRoutes>
        {/* prettier-ignore */}
        <Route path="/household/*" element={<Suspense fallback={rosterLoading}><RosterPage initialTab="households" /></Suspense>} />
        <Route
          path="/resident/*"
          element={
            <Suspense fallback={rosterLoading}>
              <RosterPage initialTab="residents" />
            </Suspense>
          }
        />
        <Route path="/area-zone/*" element={<AreaZone />} />
        <Route path="/document-record/*" element={<DocumentRecord />} />
        <Route path="/security-alert/*" element={<SecurityAlert />} />
        <Route path="/patrol-log/*" element={<PatrolLog />} />
        {/* jhipster-needle-add-route-path - JHipster will add routes here */}
        <Route path="*" element={<PageNotFound />} />
      </ErrorBoundaryRoutes>
    </div>
  );
};
