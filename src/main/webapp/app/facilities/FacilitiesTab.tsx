import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import '../shared/list/listPage.css';
import { useRouteQuery, RECORD_QUERY_KEYS } from '../gis/utils/useRouteQuery';
import { displayDay } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import FacilityDetail, { LicenseBadges } from './FacilityDetail';
import { ListExportActions } from '../shared/list/ListExport';
import {
  FACILITY_TYPES,
  GROUPS,
  fetchFacilities,
  fetchFacility,
  fetchFacilitySummary,
  typeLabel,
  type FacilitySummary,
  type Row,
} from './facilityModel';
import { useHamletScope } from '../shared/hamlet/HamletScopePicker';
import { usePhoneFilters } from '../shared/list/usePhoneFilters';
import { PageHeader, StatTiles, type StatTileItem } from '../shared/ui';
import { Button, Input, Label, NativeSelect } from '../shared/ui/primitives';
import { DataTable, DataTablePagination, StatusBadge } from '../shared/patterns';
import { useListQuery } from '../shared/hooks/useListQuery';
import { ListDetailLayout, type ListDetail } from '../shared/list/ListDetailLayout';

type Group = '' | 'CONDITIONAL' | 'OTHER';
type Filters = { group: Group; type: string; due: '' | 'LICENSE' };

/**
 * "Cơ sở kinh doanh & DN": conditional business lines (CSKD có điều kiện về ANTT) and the other businesses and enterprises of
 * the selected hamlet, with licence deadlines, employees, violations, papers and photos.
 */
export default function FacilitiesTab({ onOpenHouseholds }: { onOpenHouseholds?: () => void } = {}) {
  const scope = useHamletScope();
  return (
    <FacilitiesList
      key={scope.key}
      allHamlets={scope.all}
      scopePicker={scope.picker ?? (scope.label ? <span className="roster-scope-name">{scope.label}</span> : null)}
      onOpenHouseholds={onOpenHouseholds}
    />
  );
}

const vi = (n: number) => n.toLocaleString('vi-VN');
const totalOf = (summary: FacilitySummary | null) => (summary?.conditional ?? 0) + (summary?.other ?? 0);

const facilityColumns = (allHamlets: boolean, rowNumber: (index: number) => number): ColumnDef<Row, any>[] => [
  { id: 'index', header: 'STT', meta: { priority: 'low', mobile: 'hidden', align: 'end' }, cell: ({ row }) => vi(rowNumber(row.index)) },
  { id: 'name', header: 'Tên cơ sở', meta: { mobile: 'title' }, cell: ({ row }) => row.original.business_name || 'Chưa có tên' },
  {
    id: 'type',
    header: 'Loại hình / ngành nghề',
    meta: { label: 'Loại hình' },
    cell: ({ row }) => (
      <>
        {typeLabel(row.original.type)}
        {row.original.business_category ? <span className="text-muted-foreground"> · {row.original.business_category}</span> : null}
      </>
    ),
  },
  {
    id: 'address',
    header: 'Địa chỉ',
    cell: ({ row }) => (
      <>
        {row.original.raw_address}
        {allHamlets && row.original.hamlet_name ? <span className="text-muted-foreground"> · {row.original.hamlet_name}</span> : null}
      </>
    ),
  },
  {
    id: 'owner',
    header: 'Chủ / người đại diện',
    meta: { priority: 'low', tablet: r => (r.representative_name ? `Chủ: ${r.representative_name}` : null) },
    cell: ({ row }) => row.original.representative_name || '—',
  },
  {
    id: 'license',
    header: 'Số giấy phép',
    meta: { priority: 'low', tablet: r => (r.license_number ? `GP ${r.license_number}` : null) },
    cell: ({ row }) => row.original.license_number || '—',
  },
  {
    id: 'licenseExpiry',
    header: 'Hạn giấy phép',
    meta: { priority: 'low', tablet: r => (r.license_expiry_on ? `Hạn ${displayDay(r.license_expiry_on)}` : null) },
    cell: ({ row }) => (row.original.license_expiry_on ? displayDay(row.original.license_expiry_on) : '—'),
  },
  {
    id: 'employees',
    header: 'Nhân viên',
    meta: { priority: 'low', align: 'end', tablet: r => `${r.employee_count ?? 0} NV` },
    cell: ({ row }) => row.original.employee_count,
  },
  {
    id: 'violations',
    header: 'Vi phạm',
    meta: { priority: 'low', align: 'end', tablet: r => (Number(r.violation_count) > 0 ? `${r.violation_count} VP` : null) },
    cell: ({ row }) => row.original.violation_count,
  },
  {
    id: 'warnings',
    header: 'Cảnh báo',
    meta: { mobile: 'badge' },
    cell: ({ row }) => (
      <span className="flex flex-wrap gap-1">
        <LicenseBadges facility={row.original} />
      </span>
    ),
  },
];

const groupTiles = (summary: FacilitySummary | null): StatTileItem[] => {
  const count = (code: Group) =>
    !summary ? null : code === 'CONDITIONAL' ? summary.conditional : code === 'OTHER' ? summary.other : totalOf(summary);
  return [
    ...GROUPS.map(g => ({ key: g.code || 'ALL', label: g.label, value: count(g.code) ?? null })),
    {
      key: 'LICENSE',
      label: 'Giấy phép hết / sắp hết hạn',
      value: summary ? summary.license_due : null,
      tone: 'warning',
      hint: `Cảnh báo trước ${summary?.licenseWarningDays ?? 30} ngày`,
    },
  ];
};

/** Type filter and export actions: inline from 640px, inside the "Bộ lọc" sheet on phones. */
function FacilityFilterControls({ filters, search, onType }: { filters: Filters; search: string; onType: (type: string) => void }) {
  const searchText = search.trim();
  return (
    <>
      <div className="flex min-w-44 flex-col gap-1.5">
        <Label htmlFor="facilities-type">Loại hình</Label>
        <NativeSelect id="facilities-type" value={filters.type} onChange={e => onType(e.target.value)}>
          <option value="">Tất cả</option>
          {FACILITY_TYPES.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="roster-actions roster-list-export">
        <ListExportActions
          base="/api/facilities"
          fallbackName="danh-sach-co-so.xlsx"
          params={{
            ...(filters.group ? { group: filters.group } : {}),
            ...(filters.type ? { type: filters.type } : {}),
            ...(filters.due ? { due: filters.due } : {}),
            ...(searchText ? { search: searchText } : {}),
          }}
        />
      </div>
    </>
  );
}

function FacilitiesList({
  allHamlets,
  scopePicker,
  onOpenHouseholds,
}: {
  allHamlets: boolean;
  scopePicker?: React.ReactNode;
  onOpenHouseholds?: () => void;
}) {
  const { params: routeParams, updateQuery } = useRouteQuery();
  const [summary, setSummary] = useState<FacilitySummary | null>(null);
  const [summaryError, setSummaryError] = useState('');
  const list = useListQuery<Row, Filters>(fetchFacilities, { initialFilters: { group: 'CONDITIONAL', type: '', due: '' } });
  const { filters } = list;
  const phoneFilters = usePhoneFilters(filters.type ? 1 : 0);
  const [selected, setSelected] = useState<Row | null>(null);
  const [openError, setOpenError] = useState('');

  const loadSummary = useCallback(() => {
    setSummaryError('');
    fetchFacilitySummary()
      .then(setSummary)
      .catch(e => setSummaryError(errorText(e)));
  }, []);
  useEffect(loadSummary, [loadSummary]);

  const open = useCallback(async (id: string) => {
    setOpenError('');
    try {
      setSelected(await fetchFacility(id));
    } catch (e) {
      setOpenError(errorText(e));
    }
  }, []);
  // Opened from "Quản lý nhà trọ" (licence, employees, violations of a boarding house): ?household=<id>.
  const linked = routeParams.get('household') ?? '';
  useEffect(() => {
    if (linked) void open(linked);
  }, [linked, open]);
  const openBoarding = (id: string) =>
    updateQuery({ tab: 'boarding-houses', ...RECORD_QUERY_KEYS, page: null, section: null, household: id });
  // Name, trade, licence and owner live on the household record: open its editor in the roster.
  const editHousehold = (id: string) =>
    updateQuery({ tab: 'households', ...RECORD_QUERY_KEYS, household: id, edit: 'true', page: null, section: null, rosterTab: null });
  const changed = (facility: Row) => {
    setSelected(facility);
    loadSummary();
    list.reload();
  };
  const closeDetail = () => {
    setSelected(null);
    if (linked) updateQuery({ household: null });
  };
  const retry = () => {
    loadSummary();
    list.reload();
  };
  const filtered = filters.group !== '' || filters.due !== '' || filters.type !== '' || list.search.trim() !== '';
  const showAll = () => {
    list.setFilters({ group: '', type: '', due: '' });
    list.setSearch('');
  };

  const columns = useMemo(
    () => facilityColumns(allHamlets, index => list.page * list.pageSize + index + 1),
    [allHamlets, list.page, list.pageSize],
  );
  const foldedFilterControls = (
    <FacilityFilterControls filters={filters} search={list.search} onType={value => list.setFilter('type', value)} />
  );

  const detail: ListDetail | null = selected
    ? {
        key: selected.id,
        title: selected.business_name || 'Chưa có tên cơ sở',
        subtitle: `${typeLabel(selected.type)}${selected.business_category ? ` · ${selected.business_category}` : ''}`,
        badge: (
          <>
            {selected.is_conditional && <StatusBadge kind="facilityLicense" value="CONDITIONAL" />}
            <LicenseBadges facility={selected} />
          </>
        ),
        body: (
          <FacilityDetail
            facility={selected}
            canManage={summary?.canManage ?? false}
            canEditHousehold={summary?.canEditHousehold ?? false}
            onChanged={changed}
            onEditHousehold={editHousehold}
            onOpenBoarding={openBoarding}
            inDrawer
          />
        ),
      }
    : null;

  return (
    <div className="roster-page roster-embedded facilities-page flex flex-col gap-3">
      <PageHeader
        title="Cơ sở kinh doanh"
        count={summary ? `${vi(totalOf(summary))} cơ sở` : undefined}
        scope={scopePicker}
        actions={onOpenHouseholds ? <Button onClick={onOpenHouseholds}>Tạo từ Hộ dân →</Button> : undefined}
      />

      <StatTiles
        label="Nhóm cơ sở"
        items={groupTiles(summary)}
        selected={[filters.group || 'ALL', ...(filters.due ? ['LICENSE'] : [])]}
        onSelect={(_key, toggled) => {
          if (toggled === 'LICENSE') list.setFilter('due', filters.due ? '' : 'LICENSE');
          else list.setFilter('group', toggled === 'ALL' ? '' : (toggled as Group));
        }}
      />
      <p className="m-0 text-sm text-muted-foreground">Thêm cơ sở mới ở Danh sách hộ dân, chọn loại hình cơ sở.</p>
      <ListDetailLayout listLabel="Danh sách cơ sở" detail={detail} onClose={closeDetail}>
        <section className="flex flex-col gap-3">
          <div className="roster-filter-bar roster-filter-bar--sheet flex flex-wrap items-end gap-2" {...phoneFilters.barProps}>
            {phoneFilters.toggle}
            <div className="flex min-w-60 flex-1 flex-col gap-1.5">
              <Label htmlFor="facilities-search">Tìm tên cơ sở, địa chỉ, chủ cơ sở, số giấy phép</Label>
              <Input
                id="facilities-search"
                type="search"
                placeholder="Tìm tên cơ sở, ngành nghề, địa chỉ…"
                value={list.search}
                maxLength={100}
                onChange={e => list.setSearch(e.target.value)}
              />
            </div>
            {!phoneFilters.open && foldedFilterControls}
          </div>
          {phoneFilters.sheet(phoneFilters.open ? foldedFilterControls : null, { onReset: () => list.setFilter('type', '') })}
          <DataTable
            label="Danh sách cơ sở"
            columns={columns}
            rows={list.rows}
            getRowId={row => String(row.id)}
            loading={list.loading}
            error={list.error || summaryError || openError || null}
            onRetry={retry}
            selectedId={selected?.id ?? null}
            onRowClick={row => void open(String(row.id))}
            empty={
              <div className="flex flex-wrap items-center gap-3" role="status">
                <strong className="text-foreground">Không có cơ sở phù hợp trong bộ lọc hiện tại.</strong>
                {filtered && totalOf(summary) > 0 && (
                  <Button variant="outline" size="sm" onClick={showAll}>
                    Xem tất cả ({vi(totalOf(summary))} cơ sở)
                  </Button>
                )}
              </div>
            }
          />
          <DataTablePagination page={list.page} pageSize={list.pageSize} total={list.total} itemLabel="cơ sở" onPageChange={list.setPage} />
        </section>
      </ListDetailLayout>
    </div>
  );
}
