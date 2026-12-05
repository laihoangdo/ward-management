import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import '../shared/list/listPage.css';
import { useRouteQuery, RECORD_QUERY_KEYS } from '../gis/utils/useRouteQuery';
import { displayDay } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import { LicenseBadges } from '../facilities/FacilityDetail';
import { ListExportActions } from '../shared/list/ListExport';
import { useHamletScope } from '../shared/hamlet/HamletScopePicker';
import { usePhoneFilters } from '../shared/list/usePhoneFilters';
import { PageHeader, StatTiles, type StatTileItem } from '../shared/ui';
import { Badge, Button, Input, Label, NativeSelect } from '../shared/ui/primitives';
import { DataTable, DataTablePagination, FilterChips } from '../shared/patterns';
import { useListQuery } from '../shared/hooks/useListQuery';
import BoardingHouseDetail, { BoardingHouseBadges } from './BoardingHouseDetail';
import {
  DUE_FILTERS,
  fetchBoardingHouse,
  fetchBoardingHouses,
  fetchBoardingSummary,
  type BoardingSummary,
  type DueFilter,
  type Row,
} from './boardingModel';
import { ListDetailLayout, type ListDetail } from '../shared/list/ListDetailLayout';

/**
 * "Quản lý nhà trọ": boarding houses (nhà trọ / cơ sở lưu trú) of the hamlet view picked above, their rooms and who stays in
 * them, with reminders for tenants not declared yet, stays ending soon and rooms over capacity.
 */
/** Warnings shown as quick-figure tiles; the rest stay one tap away as chips. */
const TILE_FILTERS = DUE_FILTERS.filter(f => f.code === 'UNDECLARED' || f.code === 'EXPIRING');
const CHIP_FILTERS = DUE_FILTERS.filter(f => !TILE_FILTERS.includes(f));
type Filters = { due: DueFilter };

const vi = (n: number) => n.toLocaleString('vi-VN');

export default function BoardingHousesTab() {
  const scope = useHamletScope();
  return (
    <BoardingHouseList
      key={scope.key}
      allHamlets={scope.all}
      scopePicker={scope.picker ?? (scope.label ? <span className="roster-scope-name">{scope.label}</span> : null)}
    />
  );
}

const boardingColumns = (allHamlets: boolean, rowNumber: (index: number) => number): ColumnDef<Row, any>[] => [
  { id: 'index', header: 'STT', meta: { priority: 'low', mobile: 'hidden', align: 'end' }, cell: ({ row }) => vi(rowNumber(row.index)) },
  { id: 'name', header: 'Tên nhà trọ', meta: { mobile: 'title' }, cell: ({ row }) => row.original.business_name || 'Chưa có tên' },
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
    header: 'Chủ trọ',
    meta: { priority: 'low', tablet: r => (r.representative_name ? `Chủ: ${r.representative_name}` : null) },
    cell: ({ row }) => row.original.representative_name || '—',
  },
  {
    id: 'rooms',
    header: 'Phòng',
    meta: { priority: 'low', align: 'end', tablet: r => `${r.room_count ?? 0} phòng` },
    cell: ({ row }) => row.original.room_count,
  },
  {
    id: 'occupancy',
    header: 'Đang ở / tối đa',
    meta: { align: 'end' },
    cell: ({ row }) => `${row.original.tenant_count}/${row.original.capacity_total}`,
  },
  {
    id: 'licenseExpiry',
    header: 'Hạn giấy phép',
    meta: { priority: 'low', tablet: r => (r.license_expiry_on ? `GP ${displayDay(r.license_expiry_on)}` : null) },
    cell: ({ row }) => (row.original.license_expiry_on ? displayDay(row.original.license_expiry_on) : '—'),
  },
  {
    id: 'warnings',
    header: 'Cảnh báo',
    meta: { mobile: 'badge' },
    cell({ row }) {
      const h = row.original;
      return (
        <span className="flex flex-wrap gap-1">
          {h.undeclared_count > 0 && <Badge tone="warning">{h.undeclared_count} chưa khai báo</Badge>}
          {h.expiring_count > 0 && <Badge tone="warning">{h.expiring_count} hết hạn ở</Badge>}
          {h.over_capacity_rooms > 0 && <Badge tone="danger">{h.over_capacity_rooms} phòng vượt số người</Badge>}
          {Number(h.room_count) === 0 && <Badge>Chưa khai phòng</Badge>}
          <LicenseBadges facility={h} />
        </span>
      );
    },
  },
];

const boardingTiles = (summary: BoardingSummary | null): StatTileItem[] => [
  { key: '', label: 'Tổng nhà trọ', value: summary ? summary.total : null },
  { key: 'TENANTS', label: 'Người đang thuê', value: summary ? summary.tenants : null, selectable: false },
  { key: 'UNDECLARED', label: 'Có người chưa khai báo', value: summary ? Number(summary.undeclared ?? 0) : null, tone: 'warning' },
  {
    key: 'EXPIRING',
    label: 'Có người sắp / đã hết hạn ở',
    value: summary ? Number(summary.expiring ?? 0) : null,
    tone: 'warning',
    hint: `Nhắc trước ${summary?.warningDays ?? 30} ngày`,
  },
];

function BoardingExport({ due, search }: { due: DueFilter; search: string }) {
  const searchText = search.trim();
  return (
    <div className="roster-actions roster-list-export">
      <ListExportActions
        base="/api/boarding-houses"
        fallbackName="danh-sach-nguoi-luu-tru.xlsx"
        params={{ ...(due ? { due } : {}), ...(searchText ? { search: searchText } : {}) }}
      />
    </div>
  );
}

function BoardingHouseList({ allHamlets, scopePicker }: { allHamlets: boolean; scopePicker?: React.ReactNode }) {
  const { params: routeParams, updateQuery } = useRouteQuery();
  const [summary, setSummary] = useState<BoardingSummary | null>(null);
  const [summaryError, setSummaryError] = useState('');
  const list = useListQuery<Row, Filters>(fetchBoardingHouses, { initialFilters: { due: '' } });
  const { due } = list.filters;
  const phoneFilters = usePhoneFilters(due ? 1 : 0);
  const [selected, setSelected] = useState<Row | null>(null);
  const [openError, setOpenError] = useState('');

  const loadSummary = useCallback(() => {
    setSummaryError('');
    fetchBoardingSummary()
      .then(setSummary)
      .catch(e => setSummaryError(errorText(e)));
  }, []);
  useEffect(loadSummary, [loadSummary]);

  const open = useCallback(async (id: string) => {
    setOpenError('');
    try {
      setSelected(await fetchBoardingHouse(id));
    } catch (e) {
      setOpenError(errorText(e));
    }
  }, []);
  // Opened from the establishment screen ("Quản lý phòng & người thuê"): ?household=<id>.
  const linked = routeParams.get('household') ?? '';
  useEffect(() => {
    if (linked) void open(linked);
  }, [linked, open]);

  const changed = (house: Row) => {
    setSelected(house);
    loadSummary();
    list.reload();
  };
  const retry = () => {
    loadSummary();
    list.reload();
  };
  const openFacility = (id: string) => updateQuery({ tab: 'facilities', ...RECORD_QUERY_KEYS, page: null, section: null, household: id });
  const filtered = due !== '' || list.search.trim() !== '';
  const closeDetail = () => {
    setSelected(null);
    if (linked) updateQuery({ household: null });
  };
  const setDue = (value: DueFilter) => list.setFilter('due', value);
  const columns = useMemo(
    () => boardingColumns(allHamlets, index => list.page * list.pageSize + index + 1),
    [allHamlets, list.page, list.pageSize],
  );

  const sheetControls = (
    <>
      <div className="flex min-w-44 flex-col gap-1.5">
        <Label htmlFor="boarding-due">Cảnh báo</Label>
        <NativeSelect id="boarding-due" value={due} onChange={e => setDue(e.target.value as DueFilter)}>
          <option value="">Tất cả</option>
          {DUE_FILTERS.map(f => (
            <option key={f.code} value={f.code}>
              {f.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <BoardingExport due={due} search={list.search} />
    </>
  );

  const detail: ListDetail | null = selected
    ? {
        key: selected.id,
        title: selected.business_name || 'Nhà trọ chưa có tên',
        subtitle: selected.raw_address,
        badge: <BoardingHouseBadges house={selected} />,
        body: (
          <BoardingHouseDetail
            house={selected}
            canManage={selected.canManage ?? summary?.canManage ?? false}
            onChanged={changed}
            onOpenFacility={openFacility}
            inDrawer
          />
        ),
      }
    : null;

  return (
    <div className="roster-page roster-embedded boarding-page flex flex-col gap-3">
      <PageHeader title="Nhà trọ" count={summary ? `${vi(summary.total)} nhà trọ` : undefined} scope={scopePicker} />

      <StatTiles
        label="Số liệu nhanh nhà trọ"
        items={boardingTiles(summary)}
        selected={due}
        onSelect={key => setDue((key ?? '') as DueFilter)}
      />
      <FilterChips
        label="Lọc theo cảnh báo"
        selected={due}
        onSelect={key => setDue(due === key ? '' : (key as DueFilter))}
        items={CHIP_FILTERS.map(f => ({ key: f.code, label: f.label, count: summary ? Number(summary[f.count] ?? 0) : null }))}
      />
      <p className="m-0 text-sm text-muted-foreground">Thêm nhà trọ mới ở Danh sách hộ dân, chọn loại hình “Nhà trọ / cơ sở lưu trú”.</p>
      <ListDetailLayout listLabel="Danh sách nhà trọ" detail={detail} onClose={closeDetail}>
        <section className="flex flex-col gap-3">
          <div className="roster-filter-bar roster-filter-bar--sheet flex flex-wrap items-end gap-2" {...phoneFilters.barProps}>
            {phoneFilters.toggle}
            <div className="flex min-w-60 flex-1 flex-col gap-1.5">
              <Label htmlFor="boarding-search">Tìm tên nhà trọ, địa chỉ, chủ trọ, người đang thuê hoặc số ĐDCN đầy đủ</Label>
              <Input
                id="boarding-search"
                type="search"
                placeholder="Tên nhà trọ, địa chỉ, chủ trọ, số ĐDCN…"
                value={list.search}
                maxLength={100}
                onChange={e => list.setSearch(e.target.value)}
              />
            </div>
            {!phoneFilters.open && <BoardingExport due={due} search={list.search} />}
          </div>
          {phoneFilters.sheet(phoneFilters.open ? sheetControls : null, { onReset: () => setDue('') })}
          <DataTable
            label="Danh sách nhà trọ"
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
                <strong className="text-foreground">
                  {filtered ? 'Không có nhà trọ phù hợp trong bộ lọc hiện tại.' : 'Chưa có nhà trọ trong địa bàn.'}
                </strong>
                {filtered && (summary?.total ?? 0) > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDue('');
                      list.setSearch('');
                    }}
                  >
                    Xem tất cả ({vi(summary?.total ?? 0)} nhà trọ)
                  </Button>
                )}
              </div>
            }
          />
          <DataTablePagination
            page={list.page}
            pageSize={list.pageSize}
            total={list.total}
            itemLabel="nhà trọ"
            onPageChange={list.setPage}
          />
        </section>
      </ListDetailLayout>
    </div>
  );
}
