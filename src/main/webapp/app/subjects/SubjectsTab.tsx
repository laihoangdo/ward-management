import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import '../shared/list/listPage.css';
import type { AppUser } from '../gis/types';
import SubjectDetail, { DueBadges } from './SubjectDetail';
import SubjectForm from './SubjectForm';
import { ListExportActions } from '../shared/list/ListExport';
import {
  CATEGORIES,
  categoryLabel,
  categoryShort,
  fetchSubject,
  fetchSubjects,
  fetchSummary,
  subjectAccess,
  type Row,
  type SubjectSummary,
} from './subjectModel';
import { birthText, displayDay } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import { useHamletScope } from '../shared/hamlet/HamletScopePicker';
import { usePhoneFilters } from '../shared/list/usePhoneFilters';
import { PageHeader, StatTiles, type StatTileItem } from '../shared/ui';
import { Button, Input, Label, NativeSelect } from '../shared/ui/primitives';
import { DataTable, DataTablePagination, FilterChips } from '../shared/patterns';
import { useListQuery } from '../shared/hooks/useListQuery';
import { ListDetailLayout, type ListDetail } from '../shared/list/ListDetailLayout';

type Due = '' | 'MANAGEMENT' | 'SUMMON';
type Filters = { status: string; category: string; due: Due };

/** "Quản lý đối tượng": subjects of the selected hamlet by category, with management and interview deadlines. */
export default function SubjectsTab({ currentUser }: { currentUser: AppUser }) {
  const scope = useHamletScope();
  return (
    <SubjectsList
      key={scope.key}
      currentUser={currentUser}
      allHamlets={scope.all}
      scopePicker={scope.picker ?? (scope.label ? <span className="roster-scope-name">{scope.label}</span> : null)}
    />
  );
}

const subjectColumns = (allHamlets: boolean, rowNumber: (index: number) => number): ColumnDef<Row, any>[] => [
  {
    id: 'index',
    header: 'STT',
    meta: { priority: 'low', mobile: 'hidden', align: 'end' },
    cell: ({ row }) => rowNumber(row.index).toLocaleString('vi-VN'),
  },
  { accessorKey: 'full_name', header: 'Họ và tên', meta: { mobile: 'title' } },
  {
    id: 'birth',
    header: 'Ngày sinh',
    meta: { priority: 'low', tablet: r => (birthText(r) !== 'Chưa rõ' ? `Sinh ${birthText(r)}` : null) },
    cell: ({ row }) => birthText(row.original),
  },
  {
    accessorKey: 'identity_masked',
    header: 'Số ĐDCN',
    meta: { priority: 'low', tablet: r => (r.identity_masked ? `ĐDCN ${r.identity_masked}` : null) },
    cell: ({ getValue }) => <span className="tabular-nums">{getValue() || '—'}</span>,
  },
  {
    accessorKey: 'category',
    header: 'Hệ',
    cell: ({ row }) => (
      <>
        {categoryShort(row.original.category)}
        {row.original.subgroup ? <span className="text-muted-foreground"> · {row.original.subgroup}</span> : null}
      </>
    ),
  },
  {
    accessorKey: 'address',
    header: 'Địa chỉ',
    cell: ({ row }) => (
      <>
        {row.original.address || 'Chưa gắn hộ'}
        {allHamlets && row.original.hamlet_name ? <span className="text-muted-foreground"> · {row.original.hamlet_name}</span> : null}
      </>
    ),
  },
  { id: 'managedFrom', header: 'Đưa vào QL', meta: { priority: 'low' }, cell: ({ row }) => displayDay(row.original.managed_from) },
  {
    id: 'managedUntil',
    header: 'Hạn QL',
    meta: { priority: 'low', tablet: r => (r.managed_until ? `Hạn QL ${displayDay(r.managed_until)}` : null) },
    cell: ({ row }) => (row.original.managed_until ? displayDay(row.original.managed_until) : '—'),
  },
  {
    id: 'nextSummon',
    header: 'Gọi hỏi tiếp',
    meta: {
      priority: 'low',
      tablet: r => (r.status === 'ACTIVE' && r.next_summon_due ? `Gọi hỏi ${displayDay(r.next_summon_due)}` : null),
    },
    cell: ({ row }) => (row.original.status === 'ACTIVE' ? displayDay(row.original.next_summon_due) : '—'),
  },
  {
    id: 'due',
    header: 'Cảnh báo',
    meta: { mobile: 'badge' },
    cell: ({ row }) => (
      <span className="flex flex-wrap gap-1">
        <DueBadges subject={row.original} />
      </span>
    ),
  },
];

const subjectStatItems = (summary: SubjectSummary | null): StatTileItem[] => [
  { key: '', label: 'Đang quản lý', value: summary ? summary.active : null },
  {
    key: 'MANAGEMENT',
    label: 'Hết / sắp hết hạn quản lý',
    value: summary ? summary.managementDue : null,
    tone: 'warning',
    hint: `Cảnh báo trước ${summary?.managementWarningDays ?? 30} ngày`,
  },
  {
    key: 'SUMMON',
    label: 'Đến hạn gọi hỏi, răn đe',
    value: summary ? summary.summonDue : null,
    tone: 'warning',
    hint: `Cảnh báo trước ${summary?.summonWarningDays ?? 7} ngày`,
  },
];

/** Status filter and export actions: inline from 640px, inside the "Bộ lọc" sheet on phones. */
function SubjectFilterControls({
  filters,
  search,
  onStatus,
  canExport,
  canReveal,
}: {
  filters: Filters;
  search: string;
  onStatus: (status: string) => void;
  canExport: boolean;
  canReveal: boolean;
}) {
  const searchText = search.trim();
  return (
    <>
      <div className="flex min-w-44 flex-col gap-1.5">
        <Label htmlFor="subjects-status">Trạng thái</Label>
        <NativeSelect id="subjects-status" value={filters.status} onChange={e => onStatus(e.target.value)}>
          <option value="ACTIVE">Đang quản lý</option>
          <option value="ENDED">Đã kết thúc</option>
          <option value="ALL">Tất cả</option>
        </NativeSelect>
      </div>
      {canExport && (
        <div className="roster-actions roster-list-export">
          <ListExportActions
            base="/api/subjects"
            fallbackName="danh-sach-doi-tuong.xlsx"
            fullIdentityOption={canReveal}
            params={{
              status: filters.status,
              ...(filters.category ? { category: filters.category } : {}),
              ...(filters.due ? { due: filters.due } : {}),
              ...(searchText ? { search: searchText } : {}),
            }}
          />
        </div>
      )}
    </>
  );
}

function SubjectsList({
  currentUser,
  allHamlets,
  scopePicker,
}: {
  currentUser: AppUser;
  allHamlets: boolean;
  scopePicker?: React.ReactNode;
}) {
  const access = subjectAccess(currentUser);
  const [summary, setSummary] = useState<SubjectSummary | null>(null);
  const [summaryError, setSummaryError] = useState('');
  const list = useListQuery<Row, Filters>(fetchSubjects, { initialFilters: { status: 'ACTIVE', category: '', due: '' } });
  const { filters } = list;
  const phoneFilters = usePhoneFilters(filters.status === 'ACTIVE' ? 0 : 1);
  const [selected, setSelected] = useState<Row | null>(null);
  const [openError, setOpenError] = useState('');
  const [creating, setCreating] = useState(false);
  const political = summary?.canViewPolitical ?? access.political;
  const canManage = summary?.canManage ?? access.manage;
  const canExport = currentUser?.role === 'superadmin' || currentUser?.subAdminPermissions?.canExportReports === true;
  // Hides controls the user could not use; the server checks canRevealIdentity again and logs every full number shown.
  const canReveal = currentUser?.role === 'superadmin' || currentUser?.subAdminPermissions?.canRevealIdentity === true;

  const loadSummary = useCallback(() => {
    setSummaryError('');
    fetchSummary()
      .then(setSummary)
      .catch(e => setSummaryError(errorText(e)));
  }, []);
  useEffect(loadSummary, [loadSummary]);

  const open = async (id: string) => {
    setOpenError('');
    try {
      setSelected(await fetchSubject(id));
    } catch (e) {
      setOpenError(errorText(e));
    }
  };
  const changed = (subject: Row) => {
    setSelected(subject);
    loadSummary();
    list.reload();
  };
  const retry = () => {
    loadSummary();
    list.reload();
  };

  const columns = useMemo(
    () => subjectColumns(allHamlets, index => list.page * list.pageSize + index + 1),
    [allHamlets, list.page, list.pageSize],
  );
  const visibleCategories = CATEGORIES.filter(c => political || c.code !== 'CT');

  const foldedFilterControls = (
    <SubjectFilterControls
      filters={filters}
      search={list.search}
      onStatus={value => list.setFilter('status', value)}
      canExport={canExport}
      canReveal={canReveal}
    />
  );

  const detail: ListDetail | null = selected
    ? {
        key: selected.id,
        title: selected.full_name ?? 'Hồ sơ đối tượng',
        subtitle: `${categoryLabel(selected.category)}${selected.subgroup ? ` · ${selected.subgroup}` : ''}`,
        badge: <DueBadges subject={selected} />,
        body: (
          <SubjectDetail
            subject={selected}
            canManage={canManage}
            canRevealIdentity={canReveal}
            political={political}
            onChanged={changed}
            inDrawer
          />
        ),
      }
    : null;

  const error = list.error || summaryError || openError || null;

  return (
    <div className="roster-page roster-embedded subjects-page flex flex-col gap-3">
      <PageHeader
        title="Đối tượng"
        count={summary ? `${summary.active.toLocaleString('vi-VN')} đang quản lý` : undefined}
        scope={scopePicker}
        actions={canManage ? <Button onClick={() => setCreating(true)}>+ Đưa vào diện quản lý</Button> : undefined}
      />

      <StatTiles
        label="Số liệu nhanh đối tượng"
        items={subjectStatItems(summary)}
        selected={filters.due}
        onSelect={key => list.setFilter('due', (key ?? '') as Due)}
      />
      <FilterChips
        label="Lọc theo hệ đối tượng"
        selected={filters.category}
        onSelect={key => list.setFilter('category', key)}
        items={[
          { key: '', label: 'Tất cả', count: summary ? summary.active : null },
          ...visibleCategories.map(c => ({
            key: c.code,
            label: c.short,
            title: c.label,
            count: summary ? (summary.byCategory?.[c.code] ?? 0) : null,
          })),
        ]}
        note={political ? undefined : 'Hệ chính trị được ẩn vì tài khoản chưa có quyền riêng.'}
      />

      <ListDetailLayout listLabel="Danh sách đối tượng" detail={detail} onClose={() => setSelected(null)}>
        <section className="flex flex-col gap-3">
          <div className="roster-filter-bar roster-filter-bar--sheet flex flex-wrap items-end gap-2" {...phoneFilters.barProps}>
            {phoneFilters.toggle}
            <div className="flex min-w-60 flex-1 flex-col gap-1.5">
              <Label htmlFor="subjects-search">Tìm họ tên hoặc số ĐDCN</Label>
              <Input
                id="subjects-search"
                type="search"
                value={list.search}
                maxLength={100}
                placeholder="Họ tên, hoặc số giấy tờ (4 số trở lên)"
                onChange={e => list.setSearch(e.target.value)}
              />
            </div>
            {!phoneFilters.open && foldedFilterControls}
          </div>
          {phoneFilters.sheet(phoneFilters.open ? foldedFilterControls : null, {
            onReset: () => list.setFilter('status', 'ACTIVE'),
          })}
          <DataTable
            label="Danh sách đối tượng"
            columns={columns}
            rows={list.rows}
            getRowId={row => String(row.id)}
            loading={list.loading}
            error={error}
            onRetry={retry}
            empty="Không có đối tượng phù hợp trong địa bàn được giao."
            selectedId={selected?.id ?? null}
            onRowClick={row => void open(String(row.id))}
          />
          <DataTablePagination
            page={list.page}
            pageSize={list.pageSize}
            total={list.total}
            itemLabel="đối tượng"
            onPageChange={list.setPage}
          />
        </section>
      </ListDetailLayout>

      {creating && (
        <SubjectForm
          political={political}
          onSaved={subject => {
            setCreating(false);
            changed(subject);
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
