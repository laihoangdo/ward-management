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
import { DetailDrawer, DetailPane, PageHeader, StatTiles, useWideScreen } from '../shared/ui';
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
  const { params: routeParams, updateQuery } = useRouteQuery();
  const [summary, setSummary] = useState<BoardingSummary | null>(null);
  const [due, setDue] = useState<DueFilter>('');
  const phoneFilters = usePhoneFilters(due ? 1 : 0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(30);
  const [selected, setSelected] = useState<Row | null>(null);
  // Desktop (≥ 1024px): list and detail side by side like Danh sách hộ dân; tablet/phone keep the drawer.
  const wide = useWideScreen();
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
  const closeDetail = () => {
    setSelected(null);
    if (linked) updateQuery({ household: null });
  };
  const exportControls = (
    <div className="roster-actions roster-list-export">
      <ListExportActions
        base="/api/boarding-houses"
        fallbackName="danh-sach-nguoi-luu-tru.xlsx"
        params={{ ...(due ? { due } : {}), ...(search.trim() ? { search: search.trim() } : {}) }}
      />
    </div>
  );
  const sheetControls = (
    <>
      <label className="roster-filter-select">
        Cảnh báo
        <select
          value={due}
          onChange={e => {
            setDue(e.target.value as DueFilter);
            setPage(0);
          }}
        >
          <option value="">Tất cả</option>
          {DUE_FILTERS.map(f => (
            <option key={f.code} value={f.code}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      {exportControls}
    </>
  );
  const detailTitle = selected?.business_name || 'Nhà trọ chưa có tên';
  const detailSubtitle = selected?.raw_address;
  const detailBadge = selected ? (
    <>
      <span className="roster-badge roster-badge--muted">
        {selected.room_count} phòng · {selected.tenant_count}/{selected.capacity_total} người
      </span>
      {selected.undeclared_count > 0 && (
        <span className="roster-badge roster-badge--warn">{selected.undeclared_count} người chưa khai báo</span>
      )}
      {selected.over_capacity_rooms > 0 && (
        <span className="roster-badge subject-badge--danger">{selected.over_capacity_rooms} phòng vượt số người</span>
      )}
      <LicenseBadges facility={selected} />
    </>
  ) : undefined;
  const detailBody = selected && (
    <BoardingHouseDetail
      house={selected}
      canManage={selected.canManage ?? summary?.canManage ?? false}
      onChanged={changed}
      onOpenFacility={openFacility}
      inDrawer
    />
  );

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
          {
            key: 'UNDECLARED',
            label: 'Có người chưa khai báo',
            value: summary ? Number(summary.undeclared ?? 0) : null,
            tone: 'warning' as const,
          },
          {
            key: 'EXPIRING',
            label: 'Có người sắp / đã hết hạn ở',
            value: summary ? Number(summary.expiring ?? 0) : null,
            tone: 'warning' as const,
            hint: `Nhắc trước ${summary?.warningDays ?? 30} ngày`,
          },
        ]}
        selected={due}
        onSelect={key => {
          setDue((key ?? '') as DueFilter);
          setPage(0);
        }}
      />
      <div className="subject-summary subject-summary--due" role="group" aria-label="Lọc theo cảnh báo">
        {CHIP_FILTERS.map(f => {
          const chipCount = Number(summary?.[f.count] ?? 0);
          return (
            <button
              key={f.code}
              aria-pressed={due === f.code}
              data-has-due={chipCount > 0 ? 'true' : undefined}
              onClick={() => {
                setDue(due === f.code ? '' : f.code);
                setPage(0);
              }}
            >
              <span className="subject-count">{chipCount}</span> {f.label}
            </button>
          );
        })}
      </div>
      <p className="facility-hint">Thêm nhà trọ mới ở Danh sách hộ dân, chọn loại hình “Nhà trọ / cơ sở lưu trú”.</p>
      <div className={`roster-workspace${wide ? '' : ' roster-workspace--drawer'}${wide && selected ? ' has-selection' : ''}`}>
        <div className="roster-list-pane" aria-label="Danh sách nhà trọ">
          <section>
            <div className="roster-actions roster-filter-bar roster-filter-bar--sheet" {...phoneFilters.barProps}>
              {phoneFilters.toggle}
              <label className="roster-filter-search">
                Tìm tên nhà trọ, địa chỉ, chủ trọ, người đang thuê hoặc số ĐDCN đầy đủ
                <input
                  type="search"
                  placeholder="Tên nhà trọ, địa chỉ, chủ trọ, số ĐDCN…"
                  value={search}
                  maxLength={100}
                  onChange={e => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                />
              </label>
              {!phoneFilters.open && exportControls}
            </div>
            {phoneFilters.sheet(phoneFilters.open ? sheetControls : null, {
              onReset() {
                setDue('');
                setPage(0);
              },
            })}
            <div className="roster-table">
              <table>
                <thead>
                  <tr>
                    <th className="roster-num roster-col-desktop">STT</th>
                    <th>Tên nhà trọ</th>
                    <th>Địa chỉ</th>
                    <th className="roster-col-desktop">Chủ trọ</th>
                    <th className="roster-num roster-col-desktop">Phòng</th>
                    <th className="roster-num">Đang ở / tối đa</th>
                    <th className="roster-col-desktop">Hạn giấy phép</th>
                    <th>Cảnh báo</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((h, index) => {
                    const tabletMeta = [
                      h.representative_name ? `Chủ: ${h.representative_name}` : null,
                      `${h.room_count ?? 0} phòng`,
                      h.license_expiry_on ? `GP ${displayDay(h.license_expiry_on)}` : null,
                    ].filter(Boolean);
                    return (
                      <tr key={h.id} className="roster-table-row" data-selected={selected?.id === h.id} onClick={() => void open(h.id)}>
                        <td data-label="STT" className="roster-num roster-col-desktop">
                          {(page * pageSize + index + 1).toLocaleString('vi-VN')}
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
                          {tabletMeta.length > 0 && (
                            <div className="roster-tablet-meta">
                              {tabletMeta.map((part, partIndex) => (
                                <span key={partIndex}>{part}</span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td data-label="Địa chỉ" className="roster-cell-address">
                          {h.raw_address}
                          {allHamlets && h.hamlet_name ? <span className="roster-hamlet-tag"> · {h.hamlet_name}</span> : null}
                        </td>
                        <td data-label="Chủ trọ" className="roster-col-desktop">
                          {h.representative_name || '—'}
                        </td>
                        <td data-label="Phòng" className="roster-num roster-col-desktop">
                          {h.room_count}
                        </td>
                        <td data-label="Đang ở / tối đa" className="roster-num">
                          {h.tenant_count}/{h.capacity_total}
                        </td>
                        <td data-label="Hạn giấy phép" className="roster-col-desktop">
                          {h.license_expiry_on ? displayDay(h.license_expiry_on) : '—'}
                        </td>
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
                    );
                  })}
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
                    onClick={() => {
                      setDue('');
                      setSearch('');
                      setPage(0);
                    }}
                  >
                    Xem tất cả ({summary?.total?.toLocaleString('vi-VN')} nhà trọ)
                  </button>
                )}
              </div>
            )}
            <div className="roster-actions roster-pagination-bar">
              <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                Trang trước
              </button>
              <span>
                Trang {(page + 1).toLocaleString('vi-VN')}/{pages.toLocaleString('vi-VN')} · {total.toLocaleString('vi-VN')} nhà trọ
              </span>
              <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
                Trang sau
              </button>
            </div>
          </section>
        </div>
        {wide && selected && (
          <DetailPane recordKey={selected.id} title={detailTitle} subtitle={detailSubtitle} badge={detailBadge} onClose={closeDetail}>
            {detailBody}
          </DetailPane>
        )}
      </div>

      {!wide && (
        <DetailDrawer
          open={Boolean(selected)}
          mode="modal"
          onClose={closeDetail}
          title={detailTitle}
          subtitle={detailSubtitle}
          badge={detailBadge}
          closeLabel="Đóng chi tiết"
          className="roster-detail-drawer"
        >
          {detailBody}
        </DetailDrawer>
      )}
    </div>
  );
}
