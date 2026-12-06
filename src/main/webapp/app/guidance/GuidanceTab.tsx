import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { DetailDrawer, PageHeader } from '../shared/ui';
import '../shared/list/listPage.css';
import AttachmentGallery from '../shared/attachments/AttachmentGallery';
import { ListExportActions } from '../shared/list/ListExport';
import { usePhoneFilters } from '../shared/list/usePhoneFilters';
import { DataTable, DataTablePagination, EntryDialog, type Field } from '../shared/patterns';
import type { ColumnDef } from '@tanstack/react-table';
import { displayDay } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';

const API = '/api/guidance-documents';

export type GuidanceRow = {
  id: string;
  doc_number: string;
  issuing_authority: string;
  issued_on: string;
  title: string;
  received_on?: string | null;
  field?: string;
  summary?: string;
  notes?: string;
  version: number;
  file_count: number;
  created_by?: string;
};
type Summary = { total: number; years: number[]; authorities: string[]; receivedThisMonth: number; canManage: boolean };

const FIELDS: Field[] = [
  { key: 'docNumber', label: 'Số, ký hiệu văn bản', required: true, max: 100 },
  { key: 'issuingAuthority', label: 'Cơ quan ban hành', required: true, max: 300 },
  { key: 'issuedOn', label: 'Ngày ban hành', type: 'date', required: true },
  { key: 'receivedOn', label: 'Ngày nhận', type: 'date' },
  { key: 'field', label: 'Lĩnh vực', max: 200 },
  { key: 'title', label: 'Trích yếu / tiêu đề', type: 'textarea', required: true, max: 1000 },
  { key: 'summary', label: 'Nội dung chính cần thực hiện', type: 'textarea', max: 4000 },
  { key: 'notes', label: 'Ghi chú', type: 'textarea', max: 2000 },
];

const todayIso = () => new Date().toLocaleDateString('sv-SE');
const toForm = (row?: GuidanceRow | null): Record<string, string> => ({
  docNumber: row?.doc_number ?? '',
  issuingAuthority: row?.issuing_authority ?? '',
  issuedOn: row?.issued_on ?? '',
  receivedOn: row ? (row.received_on ?? '') : todayIso(),
  field: row?.field ?? '',
  title: row?.title ?? '',
  summary: row?.summary ?? '',
  notes: row?.notes ?? '',
});

/** "Văn bản hướng dẫn CSKV": the commune-wide register of guidance documents received, with their scanned files. */

const guidanceColumns = (rowNumber: (index: number) => number): ColumnDef<GuidanceRow, any>[] => [
  {
    id: 'index',
    header: 'STT',
    meta: { priority: 'low', mobile: 'hidden', align: 'end' },
    cell: ({ row }) => rowNumber(row.index).toLocaleString('vi-VN'),
  },
  { id: 'number', header: 'Số, ký hiệu', meta: { mobile: 'title' }, cell: ({ row }) => row.original.doc_number },
  { id: 'authority', header: 'Cơ quan ban hành', cell: ({ row }) => row.original.issuing_authority },
  { id: 'issued', header: 'Ngày ban hành', cell: ({ row }) => displayDay(row.original.issued_on) },
  { id: 'title', header: 'Trích yếu', cell: ({ row }) => row.original.title },
  {
    id: 'received',
    header: 'Ngày nhận',
    meta: { priority: 'low', tablet: g => (g.received_on ? `Nhận ${displayDay(g.received_on)}` : null) },
    cell: ({ row }) => (row.original.received_on ? displayDay(row.original.received_on) : '—'),
  },
  {
    id: 'files',
    header: 'Tệp',
    meta: { priority: 'low', align: 'end', tablet: g => `${g.file_count} tệp` },
    cell: ({ row }) => row.original.file_count,
  },
];

export default function GuidanceTab() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [search, setSearch] = useState('');
  const [year, setYear] = useState('');
  const [authority, setAuthority] = useState('');
  const phoneFilters = usePhoneFilters((year ? 1 : 0) + (authority ? 1 : 0));
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<GuidanceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(30);
  const [selected, setSelected] = useState<GuidanceRow | null>(null);
  const [editing, setEditing] = useState<GuidanceRow | 'new' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadSummary = useCallback(() => {
    axios
      .get<Summary>(`${API}/summary`)
      .then(({ data }) => setSummary(data))
      .catch(e => setError(errorText(e)));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page };
      if (search.trim()) params.search = search.trim();
      if (year) params.year = year;
      if (authority) params.authority = authority;
      const { data } = await axios.get<{ items: GuidanceRow[]; total: number; pageSize: number }>(API, { params });
      setItems(data.items);
      setTotal(data.total);
      setPageSize(data.pageSize || 30);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [search, year, authority, page]);

  useEffect(loadSummary, [loadSummary]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => setConfirmDelete(false), [selected?.id]);

  const refresh = () => {
    loadSummary();
    void load();
  };
  const save = async (data: Record<string, string>) => {
    const target = editing;
    const response =
      target === 'new' || target === null
        ? await axios.post<GuidanceRow>(API, data)
        : await axios.put<GuidanceRow>(`${API}/${target.id}`, { ...data, version: target.version });
    setSelected(response.data);
    refresh();
  };
  const remove = async () => {
    if (!selected) return;
    try {
      await axios.delete(`${API}/${selected.id}`);
      setSelected(null);
      refresh();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const canManage = summary?.canManage ?? false;
  const resetPage =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(0);
    };
  const resetFoldedFilters = () => {
    setYear('');
    setAuthority('');
    setPage(0);
  };
  const foldedFilterControls = (
    <>
      <label className="roster-filter-select">
        Năm ban hành
        <select value={year} onChange={e => resetPage(setYear)(e.target.value)}>
          <option value="">Tất cả</option>
          {summary?.years.map(y => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <label className="roster-filter-select">
        Cơ quan ban hành
        <select value={authority} onChange={e => resetPage(setAuthority)(e.target.value)}>
          <option value="">Tất cả</option>
          {summary?.authorities.map(a => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </label>
      <div className="roster-actions roster-list-export">
        <ListExportActions
          base={API}
          fallbackName="so-van-ban-huong-dan.xlsx"
          params={{
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(year ? { year } : {}),
            ...(authority ? { authority } : {}),
          }}
        />
      </div>
    </>
  );

  return (
    <div className="roster-page roster-embedded guidance-page">
      <PageHeader
        title="Văn bản hướng dẫn CSKV"
        count={
          summary
            ? `${summary.total.toLocaleString('vi-VN')} văn bản · ${summary.receivedThisMonth.toLocaleString('vi-VN')} nhận trong tháng`
            : undefined
        }
        actions={
          canManage ? (
            <button className="roster-primary" onClick={() => setEditing('new')}>
              + Vào sổ văn bản
            </button>
          ) : undefined
        }
      />
      {error && (
        <div role="alert" className="roster-error roster-error--retry">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              loadSummary();
              void load();
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      <div className="roster-workspace roster-workspace--drawer">
        <div className="roster-list-pane" aria-label="Danh sách văn bản">
          <section>
            <div className="roster-actions roster-filter-bar roster-filter-bar--sheet" {...phoneFilters.barProps}>
              {phoneFilters.toggle}
              <label className="roster-filter-search">
                Tìm số, trích yếu, cơ quan ban hành, lĩnh vực
                <input
                  type="search"
                  placeholder="Tìm số hiệu, trích yếu, cơ quan ban hành…"
                  value={search}
                  maxLength={100}
                  onChange={e => resetPage(setSearch)(e.target.value)}
                />
              </label>
              {!phoneFilters.open && foldedFilterControls}
            </div>
            {phoneFilters.sheet(phoneFilters.open ? foldedFilterControls : null, { onReset: resetFoldedFilters })}
            <DataTable
              label="Sổ văn bản hướng dẫn"
              columns={guidanceColumns(index => page * pageSize + index + 1)}
              rows={items}
              getRowId={g => String(g.id)}
              loading={loading}
              selectedId={selected ? String(selected.id) : null}
              onRowClick={g => setSelected(g)}
              empty="Chưa có văn bản phù hợp trong sổ."
            />
            <DataTablePagination
              className="roster-pagination-bar"
              page={page}
              pageSize={pageSize}
              total={total}
              itemLabel="văn bản"
              onPageChange={setPage}
            />
          </section>
        </div>
      </div>

      <DetailDrawer
        open={Boolean(selected)}
        mode="modal"
        onClose={() => setSelected(null)}
        title={selected ? `Văn bản số ${selected.doc_number}` : 'Văn bản hướng dẫn'}
        subtitle={selected?.issuing_authority}
        closeLabel="Đóng văn bản"
        className="roster-detail-drawer"
      >
        {selected && (
          <section className="roster-detail" aria-label={`Văn bản ${selected.doc_number}`}>
            {canManage && (
              <div className="roster-detail-header">
                <div className="roster-actions">
                  <button onClick={() => setEditing(selected)}>Sửa</button>
                  {confirmDelete ? (
                    <button className="roster-primary" onClick={() => void remove()}>
                      Xác nhận xoá khỏi sổ
                    </button>
                  ) : (
                    <button onClick={() => setConfirmDelete(true)}>Xoá</button>
                  )}
                </div>
              </div>
            )}
            <dl className="roster-profile">
              <div>
                <dt>Cơ quan ban hành</dt>
                <dd>{selected.issuing_authority}</dd>
              </div>
              <div>
                <dt>Ngày ban hành</dt>
                <dd>{displayDay(selected.issued_on)}</dd>
              </div>
              <div>
                <dt>Ngày nhận</dt>
                <dd>{selected.received_on ? displayDay(selected.received_on) : 'Chưa ghi'}</dd>
              </div>
              <div>
                <dt>Lĩnh vực</dt>
                <dd>{selected.field || 'Chưa ghi'}</dd>
              </div>
              <div className="roster-profile-wide">
                <dt>Trích yếu</dt>
                <dd>{selected.title}</dd>
              </div>
              <div className="roster-profile-wide">
                <dt>Nội dung chính cần thực hiện</dt>
                <dd>{selected.summary || 'Chưa ghi'}</dd>
              </div>
              <div className="roster-profile-wide">
                <dt>Ghi chú</dt>
                <dd>{selected.notes || 'Chưa có'}</dd>
              </div>
            </dl>
            <AttachmentGallery
              key={selected.id}
              base={`${API}/${selected.id}/files`}
              title="Bản quét văn bản"
              noun="tệp văn bản"
              allowPdf
              canEdit={canManage}
              hint="PDF tối đa 20 MB hoặc ảnh JPEG/PNG; tối đa 10 tệp."
            />
          </section>
        )}
      </DetailDrawer>

      {editing && (
        <EntryDialog
          title={editing === 'new' ? 'Vào sổ văn bản hướng dẫn' : `Sửa văn bản ${editing.doc_number}`}
          fields={FIELDS}
          initial={toForm(editing === 'new' ? null : editing)}
          submit={save}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
