import React, { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../shared/patterns';
import { Badge } from '../shared/ui/primitives';
import { displayDate, genderLabel } from '../shared/util/format';
import { kinds, text, type Row } from './rosterModel';

const vi = (n: number) => n.toLocaleString('vi-VN');

/** Birth date, or the year alone when that is all the source knows. */
const birthOf = (r: Row) => displayDate(r.birth_date) || (r.birth_year ? String(r.birth_year) : '');

const residentColumns = (allHamlets: boolean, page: number): ColumnDef<Row, any>[] => [
  {
    id: 'index',
    header: 'STT',
    meta: { priority: 'low', mobile: 'hidden', align: 'end' },
    cell: ({ row }) => vi(page * 30 + row.index + 1),
  },
  { id: 'name', header: 'Họ và tên', meta: { mobile: 'title' }, cell: ({ row }) => row.original.full_name },
  {
    id: 'birth',
    header: 'Ngày sinh',
    meta: { priority: 'low', tablet: r => birthOf(r) || null },
    cell: ({ row }) => (
      <>
        {displayDate(row.original.birth_date) || row.original.birth_year || 'Chưa rõ'}
        {row.original.birth_date_precision === 'YEAR' && ' (chỉ biết năm)'}
      </>
    ),
  },
  {
    id: 'identity',
    header: 'Số ĐDCN',
    meta: { priority: 'low', tablet: r => (r.identity_masked ? `ĐDCN ${r.identity_masked}` : null) },
    cell: ({ row }) => <span className="tabular-nums">{row.original.identity_masked || '—'}</span>,
  },
  {
    id: 'case',
    header: 'Số HSCT',
    meta: { priority: 'low', tablet: r => (r.case_number ? `HSCT ${r.case_number}` : null) },
    cell: ({ row }) => row.original.case_number || '—',
  },
  {
    id: 'gender',
    header: 'Giới tính',
    meta: { priority: 'low', tablet: r => (r.gender ? genderLabel(r.gender) : null) },
    cell: ({ row }) => genderLabel(row.original.gender),
  },
  { id: 'kind', header: 'Diện NK', cell: ({ row }) => kinds.find(([v]) => v === row.original.record_kind)?.[1] ?? '—' },
  {
    id: 'address',
    header: 'Địa chỉ',
    cell: ({ row }) => (
      <>
        {row.original.address || (Number(row.original.household_count) === 0 ? 'Chưa gắn hộ' : '—')}
        {allHamlets && row.original.hamlet_name ? <span className="text-muted-foreground"> · {text(row.original.hamlet_name)}</span> : null}
      </>
    ),
  },
  {
    id: 'origin',
    header: 'Nguồn',
    meta: { mobile: 'badge' },
    cell: ({ row }) => (
      <Badge tone={row.original.origin === 'EXCEL' ? 'neutral' : 'ok'}>
        {row.original.origin === 'EXCEL' ? 'Excel gốc' : 'Nhập trực tiếp'}
      </Badge>
    ),
  },
];

const householdCode = (h: Row) =>
  h.source_case_number ||
  (typeof h.code !== 'string' || !h.code ? 'Chưa có mã hộ' : h.origin === 'MANUAL' ? h.code : `Nhóm ${h.code.slice(-8)}`);

const VERIFICATION: Record<string, { label: string; tone: 'warning' | 'neutral' | 'ok' }> = {
  HEAD_CONFLICT: { label: 'Cần đối soát tên chủ hộ', tone: 'warning' },
  UNVERIFIED: { label: 'Chưa xác minh', tone: 'neutral' },
  VERIFIED: { label: 'Đã xác minh', tone: 'ok' },
};

const householdColumns = (allHamlets: boolean): ColumnDef<Row, any>[] => [
  { id: 'code', header: 'Mã / HSCT', meta: { mobile: 'title' }, cell: ({ row }) => householdCode(row.original) },
  {
    id: 'representative',
    header: 'Chủ hộ / đại diện nguồn',
    meta: { label: 'Chủ hộ / đại diện' },
    cell: ({ row }) => <span className="font-medium">{row.original.representative_name || 'Chưa rõ'}</span>,
  },
  {
    id: 'address',
    header: 'Địa chỉ',
    cell: ({ row }) => (
      <>
        {row.original.raw_address}
        {allHamlets && row.original.hamlet_name ? <span className="text-muted-foreground"> · {text(row.original.hamlet_name)}</span> : null}
      </>
    ),
  },
  {
    id: 'members',
    header: 'Thành viên đã nhập',
    meta: { align: 'end' },
    cell: ({ row }) => (typeof row.original.member_count === 'number' ? vi(row.original.member_count) : row.original.member_count),
  },
  {
    id: 'source',
    header: 'Nguồn',
    meta: { mobile: 'badge' },
    cell({ row }) {
      const h = row.original;
      // Only labels that differ from the default are shown (MASTER: no "Chưa xác minh" on every row).
      const verification =
        h.verification_status && h.verification_status !== 'UNVERIFIED' ? VERIFICATION[h.verification_status] : undefined;
      return (
        <span className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-muted-foreground">{h.origin === 'EXCEL' ? 'Excel' : 'Nhập trực tiếp'}</span>
          {!h.source_case_number && <Badge>Chưa có HSCT</Badge>}
          {h.verification_status && h.verification_status !== 'UNVERIFIED' && (
            <Badge tone={verification?.tone ?? 'ok'}>{verification?.label ?? h.verification_status}</Badge>
          )}
        </span>
      );
    },
  },
];

interface ListTableProps {
  rows: Row[];
  allHamlets: boolean;
  selectedId: string | null;
  onOpen: (id: string) => void;
  empty: React.ReactNode;
}

/** Nhân khẩu list: secondary facts are low priority (repeated under the name on tablets, labelled on phone cards). */
export function ResidentTable({ rows, allHamlets, page, selectedId, onOpen, empty }: ListTableProps & { page: number }) {
  const columns = useMemo(() => residentColumns(allHamlets, page), [allHamlets, page]);
  return (
    <DataTable
      label="Danh sách nhân khẩu"
      columns={columns}
      rows={rows}
      getRowId={r => String(r.id)}
      selectedId={selectedId}
      onRowClick={r => onOpen(String(r.id))}
      empty={empty}
    />
  );
}

/** Hộ dân list: code or case number opens the household; source and verification labels only when not default. */
export function HouseholdTable({ rows, allHamlets, selectedId, onOpen, empty }: ListTableProps) {
  const columns = useMemo(() => householdColumns(allHamlets), [allHamlets]);
  return (
    <DataTable
      label="Danh sách hộ dân"
      columns={columns}
      rows={rows}
      getRowId={r => String(r.id)}
      selectedId={selectedId}
      onRowClick={r => onOpen(String(r.id))}
      empty={empty}
    />
  );
}
