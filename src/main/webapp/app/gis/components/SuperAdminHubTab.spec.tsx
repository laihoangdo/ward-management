import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import type { AppUser } from '../types';
import { SuperAdminHubTab } from './SuperAdminHubTab';

vi.mock('axios', () => ({
  default: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), put: vi.fn(), delete: vi.fn(), isAxiosError: () => false },
}));
vi.mock('../services/rbacApiService', () => ({
  fetchAccessPolicy: vi.fn().mockResolvedValue({ enabled: false }),
  saveAccessPolicy: vi.fn(),
  fetchPermissionGroups: vi.fn().mockResolvedValue([]),
}));
vi.mock('../services/authService', () => ({
  fetchRbacAreas: vi.fn().mockResolvedValue([]),
  updateDynamicMenusOnServer: vi.fn(),
  saveAllowedEmailOnServer: vi.fn(),
  deleteAllowedEmailOnServer: vi.fn(),
  saveUserOnServer: vi.fn(),
  deleteUserOnServer: vi.fn(),
  saveHcmAdminUnitOnServer: vi.fn(),
  deleteHcmAdminUnitOnServer: vi.fn(),
  createSecurityAlert: vi.fn(),
  subscribeBlacklistedIps: vi.fn(() => () => undefined),
  addIpToBlacklist: vi.fn(),
  removeIpFromBlacklist: vi.fn(),
  resolveSecurityAlert: vi.fn(),
}));
vi.mock('./AdministrativeDirectory', () => ({ AdministrativeDirectory: () => null }));
afterEach(cleanup);

it('uses the shared page heading with the test-alert action beside it and keeps the section tabs', () => {
  render(
    <MemoryRouter>
      <SuperAdminHubTab currentUser={{ id: 'root', role: 'superadmin', fullName: 'Quản trị', rank: 'Thượng úy' } as AppUser} />
    </MemoryRouter>,
  );
  const header = screen.getByRole('heading', { level: 2, name: 'Trung tâm quản trị' }).closest('.ui-page-header') as HTMLElement;
  expect(header.textContent).toContain('Tạo cảnh báo kiểm thử');
  expect(screen.getByRole('navigation', { name: 'Mục quản trị' })).toBeTruthy();
});

it('keeps PageHeader h2 at 20px and avoids dark:* substring hijacking in gis/index.css admin light remaps', () => {
  const gisCss = readFileSync(resolve(__dirname, '../index.css'), 'utf-8');
  expect(gisCss).toContain('#__page-root :is(#superadmin-hub-tab, #subadmin-delegation-tab) h2:not(.ui-page-title)');
  const adminRemapSection = gisCss.slice(
    gisCss.indexOf('html:not(.dark) #__page-root :is(#superadmin-hub-tab, #subadmin-delegation-tab)'),
    gisCss.indexOf('#__page-root :is(#superadmin-hub-tab, #subadmin-delegation-tab) .font-mono'),
  );
  expect(adminRemapSection).not.toMatch(/\[class\*=['"](?:text|bg|border|hover:)/);
});
