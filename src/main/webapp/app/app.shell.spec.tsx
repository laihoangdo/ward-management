import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('app/routes', () => ({
  default() {
    const navigate = useNavigate();
    return (
      <div data-testid="mock-routes">
        <button type="button" onClick={() => navigate('/')}>
          Go Home
        </button>
        <button type="button" onClick={() => navigate('/dashboard')}>
          Go Dashboard
        </button>
        <button type="button" onClick={() => navigate('/gis-dashboard/overview')}>
          Go GIS Subroute
        </button>
        <button type="button" onClick={() => navigate('/admin/health')}>
          Go Admin Health
        </button>
        <button type="button" onClick={() => navigate('/roster')}>
          Go Roster
        </button>
      </div>
    );
  },
}));

vi.mock('app/shared/layout/header/header', () => ({
  default: () => <header data-testid="jhipster-header" />,
}));

vi.mock('app/shared/layout/footer/footer', () => ({
  default: () => <footer data-testid="jhipster-footer" />,
}));

vi.mock('react-toastify', () => ({
  ToastContainer: () => null,
}));

import { AppContent, syncShellClass } from './app';

const createTestStore = () =>
  configureStore({
    reducer: {
      authentication: () => ({
        isAuthenticated: true,
        account: { authorities: ['ROLE_ADMIN'] },
      }),
      applicationProfile: () => ({
        ribbonEnv: '',
        inProduction: false,
        isOpenAPIEnabled: false,
      }),
    },
  });

const renderAtRoute = (initialPath: string) =>
  render(
    <Provider store={createTestStore()}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppContent />
      </MemoryRouter>
    </Provider>,
  );

describe('app shell Bootstrap isolation', () => {
  beforeEach(() => {
    document.body.className = '';
  });

  afterEach(() => {
    cleanup();
    document.body.className = '';
  });

  it('removes jhipster-shell from body on /dashboard and /gis-dashboard routes', () => {
    document.body.classList.add('jhipster-shell');

    expect(syncShellClass('/dashboard')).toBe(true);
    expect(document.body.classList.contains('jhipster-shell')).toBe(false);

    document.body.classList.add('jhipster-shell');
    expect(syncShellClass('/dashboard/households')).toBe(true);
    expect(document.body.classList.contains('jhipster-shell')).toBe(false);

    const customRoot = document.createElement('div');
    customRoot.classList.add('jhipster-shell');
    expect(syncShellClass('/gis-dashboard', customRoot)).toBe(true);
    expect(customRoot.classList.contains('jhipster-shell')).toBe(false);

    customRoot.classList.add('jhipster-shell');
    expect(syncShellClass('/gis-dashboard/area-map', customRoot)).toBe(true);
    expect(customRoot.classList.contains('jhipster-shell')).toBe(false);
  });

  it('adds jhipster-shell to body on /, /admin/health and /roster routes', () => {
    for (const path of ['/', '/admin/health', '/roster', '/entities/household', '/dashboards']) {
      document.body.classList.remove('jhipster-shell');
      expect(syncShellClass(path)).toBe(false);
      expect(document.body.classList.contains('jhipster-shell')).toBe(true);
    }
  });

  it('toggles cleanly when navigating between / and /dashboard', () => {
    const view = renderAtRoute('/');
    expect(document.body.classList.contains('jhipster-shell')).toBe(true);
    expect(screen.getByTestId('jhipster-header')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Go Dashboard' }));
    expect(document.body.classList.contains('jhipster-shell')).toBe(false);
    expect(screen.queryByTestId('jhipster-header')).toBeNull();
    const wrapper = view.container.querySelector('.gis-viewport-wrapper');
    expect(wrapper?.className).toContain('bg-[var(--gis-background,#f4f7f6)]');

    fireEvent.click(screen.getByRole('button', { name: 'Go Admin Health' }));
    expect(document.body.classList.contains('jhipster-shell')).toBe(true);
    expect(screen.getByTestId('jhipster-header')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Go GIS Subroute' }));
    expect(document.body.classList.contains('jhipster-shell')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Go Roster' }));
    expect(document.body.classList.contains('jhipster-shell')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Go Home' }));
    expect(document.body.classList.contains('jhipster-shell')).toBe(true);

    view.unmount();
    expect(document.body.classList.contains('jhipster-shell')).toBe(false);
  });

  it('scopes home.scss CTA and login buttons inside body.jhipster-shell with Bootstrap button custom properties', () => {
    const homeScss = readFileSync(resolve(__dirname, 'modules/home/home.scss'), 'utf-8');
    expect(homeScss).toMatch(/body\.jhipster-shell\s*\{/);
    expect(homeScss).toContain('.btn.home-hero-cta');
    expect(homeScss).toContain('.btn.home-login-btn');
    expect(homeScss).toContain('h1.home-portal-title');
    expect(homeScss).toContain('--bs-btn-bg:');
    expect(homeScss).toContain('--bs-btn-color:');
    expect(homeScss).toContain('--bs-btn-hover-bg:');
    expect(homeScss).toContain('--bs-btn-active-bg:');
  });
});
