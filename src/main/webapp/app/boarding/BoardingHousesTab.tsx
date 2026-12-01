import React, { useCallback, useEffect, useState } from 'react';
import '../roster/roster.css';
import '../subjects/subjects.css';
import './boarding.css';
import { useRouteQuery, RECORD_QUERY_KEYS } from '../gis/utils/useRouteQuery';
import { displayDay, errorText } from '../subjects/subjectModel';
import { LicenseBadges } from '../facilities/FacilityDetail';
import { ListExportActions } from '../roster/ListExport';
import { useHamletScope } from '../roster/HamletScopePicker';
import { usePhoneFilters } from '../roster/usePhoneFilters';
import { PageHeader, StatTiles } from '../shared/ui';
import BoardingHouseDetail from './BoardingHouseDetail';
import {
  DUE_FILTERS,
  fetchBoardingHouse,
  fetchBoardingHouses,
  fetchBoardingSummary,
  type BoardingSummary,
  type DueFilter,
  type Row,
} from './boardingModel';

/**
 * "Quản lý nhà trọ": boarding houses (nhà trọ / cơ sở lưu trú) of the hamlet view picked above, their rooms and who stays in
 * them, with reminders for tenants not declared yet, stays ending soon and rooms over capacity.
 */
/** Warnings shown as quick-figure tiles; the rest stay one tap away as chips. */
const TILE_FILTERS = DUE_FILTERS.filter(f => f.code === 'UNDECLARED' || f.code === 'EXPIRING');
const CHIP_FILTERS = DUE_FILTERS.filter(f => !TILE_FILTERS.includes(f));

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

function BoardingHouseList({ allHamlets, scopePicker }: { allHamlets: boolean; scopePicker?: React.ReactNode }) {
  const phoneFilters = usePhoneFilters();
  const { params: routeParams, updateQuery } = useRouteQuery();
  const [summary, setSummary] = useState<BoardingSummary | null>(null);
  const [due, setDue] = useState<DueFilter>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(30);
  const [selected, setSelected] = useState<Row | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadSummary = useCallback(() => {
    fetchBoardingSummary()
      .then(setSummary)
      .catch(e => setError(errorText(e)));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page };
      if (due) params.due = due;
      if (search.trim()) params.search = search.trim();
      const data = await fetchBoardingHouses(params);
      setItems(data.items);
      setTotal(data.total);
      setPageSize(data.pageSize || 30);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [due, search, page]);

  useEffect(loadSummary, [loadSummary]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const open = useCallback(async (id: string) => {
    try {
      setSelected(await fetchBoardingHouse(id));
    } catch (e) {
      setError(errorText(e));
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
    void load();
  };
  const openFacility = (id: string) => updateQuery({ tab: 'facilities', ...RECORD_QUERY_KEYS, page: null, section: null, household: id });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const filtered = due !== '' || search.trim() !== '';

  return (
    <div className="roster-page roster-embedded boarding-page">
      <PageHeader title="Nhà trọ" count={summary ? `${summary.total.toLocaleString('vi-VN')} nhà trọ` : undefined} scope={scopePicker} />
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

      <StatTiles
        label="Số liệu nhanh nhà trọ"
        items={[
          { key: '', label: 'Tổng nhà trọ', value: summary?.total ?? null },
          { key: 'TENANTS', label: 'Người đang thuê', value: summary?.tenants ?? null, selectable: false },
          ...TILE_FILTERS.map(f => ({
            key: f.code,
            label: f.label,
            value: summary ? Number(summary[f.count] ?? 0) : null,
            tone: 'warning' as const,
            hint: f.code === 'EXPIRING' ? `Nhắc trước ${summary?.warningDays ?? 30} ngày` : undefined,
          })),
        ]}
        selected={due}
        onSelect={key => {
          setDue((key ?? '') as DueFilter);
          setPage(0);
        }}
      />
      <div className="subject-summary subject-summary--due" role="group" aria-label="Lọc theo cảnh báo">
        {CHIP_FILTERS.map(f => {
          const count = Number(summary?.[f.count] ?? 0);
          return (
            <button
              key={f.code}
              aria-pressed={due === f.code}
              data-has-due={count > 0 ? 'true' : undefined}
              onClick={() => {
                setDue(due === f.code ? '' : f.code);
                setPage(0);
              }}
            >
              <span className="subject-count">{count}</span> {f.label}
            </button>
          );
        })}
      </div>
      <p className="facility-hint">Thêm nhà trọ mới ở Danh sách hộ dân, chọn loại hình “Nhà trọ / cơ sở lưu trú”.</p>
      <div className={`roster-workspace ${selected ? 'has-selection' : ''}`}>
        <div className="roster-list-pane" aria-label="Danh sách nhà trọ">
          <section>
            <div className="roster-actions roster-filter-bar" {...phoneFilters.barProps}>
              {phoneFilters.toggle}
              <label className="roster-filter-search">
                Tìm tên nhà trọ, địa chỉ, chủ trọ, người đang thuê hoặc số ĐDCN đầy đủ
                <input
                  type="search"
                  value={search}
                  maxLength={100}
                  onChange={e => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                />
              </label>
              <div className="roster-actions roster-list-export">
                <ListExportActions
                  base="/api/boarding-houses"
                  fallbackName="danh-sach-nguoi-luu-tru.xlsx"
                  params={{ ...(due ? { due } : {}), ...(search.trim() ? { search: search.trim() } : {}) }}
                />
              </div>
            </div>
            <div className="roster-table">
              <table>
                <thead>
                  <tr>
                    <th className="roster-num">STT</th>
                    <th>Tên nhà trọ</th>
                    <th>Địa chỉ</th>
                    <th>Chủ trọ</th>
                    <th className="roster-num">Phòng</th>
                    <th className="roster-num">Đang ở / tối đa</th>
                    <th>Hạn giấy phép</th>
                    <th>Cảnh báo</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((h, index) => (
                    <tr key={h.id} className="roster-table-row" data-selected={selected?.id === h.id} onClick={() => void open(h.id)}>
                      <td data-label="STT" className="roster-num">
                        {page * pageSize + index + 1}
                      </td>
                      <td className="roster-cell-identity">
                        <button
                          className="roster-row-link"
                          onClick={e => {
                            e.stopPropagation();
                            void open(h.id);
                          }}
                        >
                          {h.business_name || 'Chưa có tên'}
                        </button>
                      </td>
                      <td data-label="Địa chỉ" className="roster-cell-address">
                        {h.raw_address}
                        {allHamlets && h.hamlet_name ? <span className="roster-hamlet-tag"> · {h.hamlet_name}</span> : null}
                      </td>
                      <td data-label="Chủ trọ">{h.representative_name || '—'}</td>
                      <td data-label="Phòng" className="roster-num">
                        {h.room_count}
                      </td>
                      <td data-label="Đang ở / tối đa" className="roster-num">
                        {h.tenant_count}/{h.capacity_total}
                      </td>
                      <td data-label="Hạn giấy phép">{h.license_expiry_on ? displayDay(h.license_expiry_on) : '—'}</td>
                      <td data-label="Cảnh báo">
                        <span className="subject-badges">
                          {h.undeclared_count > 0 && (
                            <span className="roster-badge roster-badge--warn">{h.undeclared_count} chưa khai báo</span>
                          )}
                          {h.expiring_count > 0 && <span className="roster-badge roster-badge--warn">{h.expiring_count} hết hạn ở</span>}
                          {h.over_capacity_rooms > 0 && (
                            <span className="roster-badge subject-badge--danger">{h.over_capacity_rooms} phòng vượt số người</span>
                          )}
                          {Number(h.room_count) === 0 && <span className="roster-badge roster-badge--muted">Chưa khai phòng</span>}
                          <LicenseBadges facility={h} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {loading && items.length === 0 && (
              <p role="status" className="roster-empty-hint">
                Đang tải…
              </p>
            )}
            {!loading && items.length === 0 && (
              <div className="roster-empty" role="status">
                <strong>{filtered ? 'Không có nhà trọ phù hợp trong bộ lọc hiện tại.' : 'Chưa có nhà trọ trong địa bàn.'}</strong>
                {filtered && (summary?.total ?? 0) > 0 && (
                  <button
                    type="button"
                    className="gis-btn-secondary mt-2 self-start"
                    onClick={() => {
                      setDue('');
                      setSearch('');
                      setPage(0);
                    }}
                  >
                    Xem tất cả ({summary?.total} nhà trọ)
                  </button>
                )}
              </div>
            )}
            <div className="roster-actions roster-pagination-bar">
              <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                Trang trước
              </button>
              <span>
                Trang {page + 1}/{pages} · {total} nhà trọ
              </span>
              <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
                Trang sau
              </button>
            </div>
          </section>
        </div>
        {selected && (
          <div className="roster-detail-pane" tabIndex={-1}>
            <BoardingHouseDetail
              house={selected}
              canManage={selected.canManage ?? summary?.canManage ?? false}
              onChanged={changed}
              onOpenFacility={openFacility}
              onClose={() => {
                setSelected(null);
                if (linked) updateQuery({ household: null });
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
