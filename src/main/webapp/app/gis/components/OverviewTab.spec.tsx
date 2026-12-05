import React from 'react';
import { cleanup, render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { OverviewTab } from './OverviewTab';

afterEach(cleanup);

describe('Overview operational shortcuts', () => {
  it('opens the expiry filter and does not promise unsupported completeness', () => {
    const open = vi.fn();
    render(<OverviewTab households={[]} onNavigateTab={vi.fn()} onSelectHousehold={vi.fn()} onOpenExpiringDocuments={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem hồ sơ sắp hết hạn' }));
    expect(open).toHaveBeenCalledOnce();
    expect(screen.queryByText('100% đã thu thập hồ sơ')).toBeNull();
  });
  it('does not offer the work queue document shortcut without menu access', () => {
    render(<OverviewTab households={[]} onNavigateTab={vi.fn()} onSelectHousehold={vi.fn()} canNavigate={() => false} />);
    expect(screen.queryByRole('button', { name: 'Xem hồ sơ sắp hết hạn' })).toBeNull();
  });
});

describe('Overview attention block placement', () => {
  // Which block comes first in document order: the attention list or the headline figures.
  const firstBlock = () =>
    document.querySelector('[aria-labelledby="work-queue-title"], #stat-total-card')?.id === 'stat-total-card' ? 'figures' : 'attention';
  it('shows the scope and keeps a quiet attention line after the figures when nothing needs action', () => {
    render(
      <OverviewTab
        households={[{ id: '1', code: 'H1', hamlet: 'Trung Chánh 2', status: 'normal', residentsCount: 1 } as never]}
        onNavigateTab={vi.fn()}
        onSelectHousehold={vi.fn()}
      />,
    );
    expect(screen.getByText('Phạm vi đang xem: Trung Chánh 2')).toBeDefined();
    expect(screen.getByText(/Không có hộ mang trạng thái cảnh báo/)).toBeDefined();
    expect(firstBlock()).toBe('figures');
  });
  it('shows the figures first and the attention list right after them when households carry a warning', () => {
    render(
      <OverviewTab
        households={[{ id: '2', code: 'H2', hamlet: 'Trung Chánh 2', status: 'warning', ownerName: 'Hộ thử', residentsCount: 1 } as never]}
        onNavigateTab={vi.fn()}
        onSelectHousehold={vi.fn()}
      />,
    );
    expect(firstBlock()).toBe('figures');
    expect(screen.getByRole('button', { name: /Hộ thử · H2/ })).toBeDefined();
  });
});

describe('OverviewTab movement slot', () => {
  it('places the movement block right after the attention section', () => {
    render(
      <OverviewTab households={[]} onNavigateTab={vi.fn()} onSelectHousehold={vi.fn()} movement={<section aria-label="Biến động thử" />} />,
    );
    const attention = screen.getByRole('heading', { name: 'Cần chú ý' }).closest('section') as HTMLElement;
    const movement = screen.getByRole('region', { name: 'Biến động thử' });
    expect(attention.nextElementSibling).toBe(movement);
  });
});

describe('OverviewTab VNPT iCivic 3-tier layout and Decision 1A', () => {
  it('does not render legacy "• Số" prefix cards or repeated top overview title banner', () => {
    const onSelectHousehold = vi.fn();
    const onNavigateTab = vi.fn();
    const household = {
      id: '10',
      code: 'HK-10',
      houseNumber: '',
      street: 'Đường Phan Văn Hớn',
      hamlet: 'Ấp Bắc Lân',
      ownerName: 'Nguyễn Văn A',
      type: 'household',
      status: 'normal',
      residentsCount: 3,
    } as never;

    render(<OverviewTab households={[household]} onNavigateTab={onNavigateTab} onSelectHousehold={onSelectHousehold} />);

    expect(document.querySelector('#overview-title')).toBeNull();
    expect(screen.queryByText(/Trạng thái địa bàn hôm nay/)).toBeNull();
    expect(screen.queryByText(/^Số\s*$/)).toBeNull();
    expect(screen.queryByText(/Số Đường Phan Văn Hớn/)).toBeNull();

    const featured = screen.getByRole('heading', { name: 'Hộ dân nổi bật / cần theo dõi' }).closest('section') as HTMLElement;
    expect(featured.textContent).toContain('Đường Phan Văn Hớn, Ấp Bắc Lân');
    fireEvent.click(within(featured).getByRole('button', { name: /Nguyễn Văn A/ }));
    expect(onSelectHousehold).toHaveBeenCalledWith(household);

    fireEvent.click(within(featured).getByRole('button', { name: /Xem thêm/ }));
    expect(onNavigateTab).toHaveBeenCalledWith('households');
  });

  it('shows mobile quick-access launcher tiles filtered by canNavigate', () => {
    const onNavigateTab = vi.fn();
    const first = render(<OverviewTab households={[]} onNavigateTab={onNavigateTab} onSelectHousehold={vi.fn()} />);

    const launcher = screen.getByRole('heading', { name: 'Truy cập nhanh' }).closest('section') as HTMLElement;
    for (const label of ['Hộ dân', 'Nhân khẩu', 'Bản đồ 3D', 'Cơ sở KD', 'Nhà trọ', 'Giấy tờ']) {
      expect(within(launcher).getByRole('button', { name: label })).toBeDefined();
    }
    fireEvent.click(within(launcher).getByRole('button', { name: 'Nhà trọ' }));
    expect(onNavigateTab).toHaveBeenCalledWith('boarding-houses');
    first.unmount();

    const second = render(
      <OverviewTab
        households={[]}
        onNavigateTab={onNavigateTab}
        onSelectHousehold={vi.fn()}
        canNavigate={tab => tab !== 'field-3d-map' && tab !== 'boarding-houses'}
      />,
    );
    const filteredLauncher = screen.getByRole('heading', { name: 'Truy cập nhanh' }).closest('section') as HTMLElement;
    expect(within(filteredLauncher).queryByRole('button', { name: 'Bản đồ 3D' })).toBeNull();
    expect(within(filteredLauncher).queryByRole('button', { name: 'Nhà trọ' })).toBeNull();
    expect(within(filteredLauncher).getByRole('button', { name: 'Hộ dân' })).toBeDefined();
    second.unmount();

    render(<OverviewTab households={[]} onNavigateTab={onNavigateTab} onSelectHousehold={vi.fn()} canNavigate={() => false} />);
    expect(screen.queryByRole('heading', { name: 'Truy cập nhanh' })).toBeNull();
  });

  it('displays real expiring document count on KPI #4 when provided and hides recent activity section if user lacks logs permission', () => {
    const onOpenExpiringDocuments = vi.fn();
    render(
      <OverviewTab
        households={[]}
        onNavigateTab={vi.fn()}
        onSelectHousehold={vi.fn()}
        onOpenExpiringDocuments={onOpenExpiringDocuments}
        expiringDocumentCount={1}
        canNavigate={tab => tab !== 'logs'}
      />,
    );

    const warningCard = document.querySelector('#stat-warning-card') as HTMLElement;
    expect(document.querySelector('#stat-warning-value')?.textContent).toBe('1');
    expect(warningCard.textContent).toContain('1 giấy tờ cần xử lý · 0 hộ cảnh báo');
    fireEvent.click(within(warningCard).getByRole('button', { name: /Hồ sơ sắp hết hạn/ }));
    expect(onOpenExpiringDocuments).toHaveBeenCalledOnce();
    expect(screen.queryByRole('heading', { name: 'Hoạt động địa bàn gần đây' })).toBeNull();
  });

  it('renders recent activity logs when permitted and shows local retry when recentLogsError or expiringDocumentsError is set', () => {
    const onNavigateTab = vi.fn();
    const onRetryRecentLogs = vi.fn();
    const onRetryExpiringDocuments = vi.fn();
    const logs = Array.from({ length: 6 }, (_, i) => ({
      id: `LOG-${i + 1}`,
      timestamp: `03/12/2026 09:0${i}:00`,
      createdAt: 1000 + i,
      actionType: 'profile_update' as const,
      actionLabel: `Cập nhật hồ sơ #${i + 1}`,
      officerName: 'Trung tá Nguyễn Văn Thành',
      officerBadge: '1111-1111',
      targetType: 'household' as const,
      targetTitle: `Hộ ${i + 1}`,
      details: `Chi tiết #${i + 1}`,
    }));

    const view = render(<OverviewTab households={[]} onNavigateTab={onNavigateTab} onSelectHousehold={vi.fn()} recentLogs={logs} />);
    const activity = screen.getByRole('heading', { name: 'Hoạt động địa bàn gần đây' }).closest('section') as HTMLElement;
    expect(activity.textContent).toContain('Cập nhật hồ sơ #1');
    expect(activity.textContent).toContain('Cập nhật hồ sơ #5');
    expect(activity.textContent).not.toContain('Cập nhật hồ sơ #6');
    fireEvent.click(within(activity).getByRole('button', { name: /Nhật ký/ }));
    expect(onNavigateTab).toHaveBeenCalledWith('logs');

    view.rerender(
      <OverviewTab
        households={[]}
        onNavigateTab={onNavigateTab}
        onSelectHousehold={vi.fn()}
        recentLogs={[]}
        recentLogsError="Chưa tải được hoạt động gần đây."
        onRetryRecentLogs={onRetryRecentLogs}
        expiringDocumentsError="Chưa tải được hồ sơ giấy tờ."
        onRetryExpiringDocuments={onRetryExpiringDocuments}
      />,
    );

    const retryLogsBtn = within(
      screen.getByRole('heading', { name: 'Hoạt động địa bàn gần đây' }).closest('section') as HTMLElement,
    ).getByRole('button', { name: 'Thử lại' });
    fireEvent.click(retryLogsBtn);
    expect(onRetryRecentLogs).toHaveBeenCalledOnce();

    const warningCard = document.querySelector('#stat-warning-card') as HTMLElement;
    const retryDocsBtn = within(warningCard).getByRole('button', { name: 'Thử lại' });
    expect(retryDocsBtn.parentElement?.closest('button')).toBeNull();
    fireEvent.click(retryDocsBtn);
    expect(onRetryExpiringDocuments).toHaveBeenCalledOnce();
  });

  it('renders all warning rows per page without summary (no 5-row truncation dropping rows 6–10)', () => {
    const warningHouseholds = Array.from({ length: 12 }, (_, idx) => ({
      id: `warn-${idx + 1}`,
      code: `HK-W-${idx + 1}`,
      ownerName: `Chủ hộ cảnh báo ${idx + 1}`,
      hamlet: 'Ấp Bắc Lân',
      status: 'warning',
      residentsCount: 2,
    })) as never[];

    render(<OverviewTab households={warningHouseholds} onNavigateTab={vi.fn()} onSelectHousehold={vi.fn()} />);

    const attention = screen.getByRole('heading', { name: 'Cần chú ý' }).closest('section') as HTMLElement;
    for (let i = 1; i <= 10; i++) {
      expect(within(attention).getByRole('button', { name: new RegExp(`Chủ hộ cảnh báo ${i} · HK-W-${i}\\b`) })).toBeDefined();
    }
    expect(within(attention).queryByRole('button', { name: /Chủ hộ cảnh báo 11 · HK-W-11/ })).toBeNull();

    fireEvent.click(within(attention).getByRole('button', { name: 'Trang sau' }));
    expect(within(attention).getByRole('button', { name: /Chủ hộ cảnh báo 11 · HK-W-11/ })).toBeDefined();
    expect(within(attention).getByRole('button', { name: /Chủ hộ cảnh báo 12 · HK-W-12/ })).toBeDefined();
    expect(within(attention).queryByRole('button', { name: /Chủ hộ cảnh báo 1 · HK-W-1\b/ })).toBeNull();
  });

  it('sanitizes raw custom-<uuid> identifiers and formats actor/timestamp in RecentActivitySection', () => {
    const rawUuid = 'fd9b7519-1234-4abc-9def-0123456789ab';
    const logs = [
      {
        id: 'LOG-3D-1',
        timestamp: '2026-12-04T07:15:00Z',
        createdAt: 2000,
        actionType: 'map_3d' as const,
        actionLabel: 'Bản đồ 3D: Lưu công trình',
        officerName: 'Trung tá Nguyễn Văn Thành',
        officerBadge: '1111-1111',
        targetType: 'area' as const,
        targetCode: `custom-${rawUuid}`,
        targetTitle: `custom-${rawUuid}`,
        details: `Bản đồ 3D: Lưu công trình custom-${rawUuid}`,
      },
      {
        id: 'LOG-3D-2',
        timestamp: '2026-12-04T08:00:00Z',
        createdAt: 1999,
        actionType: 'map_3d' as const,
        actionLabel: '',
        officerName: `custom-${rawUuid}`,
        officerBadge: '',
        targetType: 'area' as const,
        targetCode: rawUuid,
        targetTitle: '',
        details: `Bản đồ 3D: Lưu công trình custom-${rawUuid}`,
      },
    ];

    render(<OverviewTab households={[]} onNavigateTab={vi.fn()} onSelectHousehold={vi.fn()} recentLogs={logs} />);
    const activity = screen.getByRole('heading', { name: 'Hoạt động địa bàn gần đây' }).closest('section') as HTMLElement;

    expect(activity.textContent).toContain('Bản đồ 3D: Lưu công trình');
    expect(activity.textContent).toContain('Trung tá Nguyễn Văn Thành');
    expect(activity.textContent).toContain('Cán bộ (mã fd9b7519)');
    expect(activity.textContent).toContain('04/12/2026 14:15');
    expect(activity.textContent).not.toContain(rawUuid);
    expect(activity.textContent).not.toContain(`custom-${rawUuid}`);
  });
});
