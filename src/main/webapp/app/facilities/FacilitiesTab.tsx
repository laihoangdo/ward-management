import React, { useCallback, useEffect, useState } from 'react';
import '../roster/roster.css';
import '../subjects/subjects.css';
import { useRouteQuery, RECORD_QUERY_KEYS } from '../gis/utils/useRouteQuery';
import { displayDay, errorText } from '../subjects/subjectModel';
import FacilityDetail, { LicenseBadges } from './FacilityDetail';
import { ListExportActions } from '../roster/ListExport';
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
import { useHamletScope } from '../roster/HamletScopePicker';
import { usePhoneFilters } from '../roster/usePhoneFilters';
import { DetailDrawer, DetailPane, PageHeader, StatTiles, useWideScreen } from '../shared/ui';

/**
 * "Cơ sở kinh doanh & DN": conditional business lines (CSKD có điều kiện về ANTT) and the other businesses and enterprises of
 * the selected hamlet, with licence deadlines, employees, violations, papers and photos.
 */
/** Facilities of the hamlet view picked above (one hamlet, the commune or all hamlets). */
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
  const [group, setGroup] = useState<'' | 'CONDITIONAL' | 'OTHER'>('CONDITIONAL');
  const [type, setType] = useState('');
  const phoneFilters = usePhoneFilters(type ? 1 : 0);
  const [due, setDue] = useState(false);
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
    fetchFacilitySummary()
      .then(setSummary)
      .catch(e => setError(errorText(e)));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page };
      if (group) params.group = group;
      if (type) params.type = type;
      if (due) params.due = 'LICENSE';
      if (search.trim()) params.search = search.trim();
      const data = await fetchFacilities(params);
      setItems(data.items);
      setTotal(data.total);
      setPageSize(data.pageSize || 30);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [group, type, due, search, page]);

  useEffect(loadSummary, [loadSummary]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const open = useCallback(async (id: string) => {
    try {
      setSelected(await fetchFacility(id));
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  // Opened from "Quản lý nhà trọ" (licence, employees, violations of a boarding house): ?household=<id>.
  const linked = routeParams.get('household') ?? '';
  useEffect(() => {
    if (linked) void open(linked);
  }, [linked, open]);
  const openBoarding = (id: string) =>
    updateQuery({ tab: 'boarding-houses', ...RECORD_QUERY_KEYS, page: null, section: null, household: id });
  const changed = (facility: Row) => {
    setSelected(facility);
    loadSummary();
    void load();
  };
  // Name, trade, licence and owner live on the household record: open its editor in the roster.
  const editHousehold = (id: string) =>
    updateQuery({ tab: 'households', ...RECORD_QUERY_KEYS, household: id, edit: 'true', page: null, section: null, rosterTab: null });

  const count = (code: string) =>
    code === 'CONDITIONAL' ? summary?.conditional : code === 'OTHER' ? summary?.other : (summary?.conditional ?? 0) + (summary?.other ?? 0);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const closeDetail = () => {
    setSelected(null);
    if (linked) updateQuery({ household: null });
  };
  const resetFoldedFilters = () => {
    setType('');
    setPage(0);
  };
  const foldedFilterControls = (
    <>
      <label className="roster-filter-select">
        Loại hình
        <select
          value={type}
          onChange={e => {
            setType(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Tất cả</option>
          {FACILITY_TYPES.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="roster-actions roster-list-export">
        <ListExportActions
          base="/api/facilities"
          fallbackName="danh-sach-co-so.xlsx"
          params={{
            ...(group ? { group } : {}),
            ...(type ? { type } : {}),
            ...(due ? { due: 'LICENSE' } : {}),
            ...(search.trim() ? { search: search.trim() } : {}),
          }}
        />
      </div>
    </>
  );
  const detailTitle = selected?.business_name || 'Chưa có tên cơ sở';
  const detailSubtitle = selected
    ? `${typeLabel(selected.type)}${selected.business_category ? ` · ${selected.business_category}` : ''}`
    : undefined;
  const detailBadge = selected ? (
    <>
      {selected.is_conditional && <span className="roster-badge roster-badge--ok">Ngành nghề có điều kiện về ANTT</span>}
      <LicenseBadges facility={selected} />
    </>
  ) : undefined;
  const detailBody = selected && (
    <FacilityDetail
      facility={selected}
      canManage={summary?.canManage ?? false}
      canEditHousehold={summary?.canEditHousehold ?? false}
      onChanged={changed}
      onEditHousehold={editHousehold}
      onOpenBoarding={openBoarding}
      inDrawer
    />
  );

  return (
    <div className="roster-page roster-embedded facilities-page">
      <PageHeader
        title="Cơ sở kinh doanh"
        count={summary ? `${((summary.conditional ?? 0) + (summary.other ?? 0)).toLocaleString('vi-VN')} cơ sở` : undefined}
        scope={scopePicker}
        actions={
          onOpenHouseholds ? (
            <button type="button" className="roster-primary" onClick={onOpenHouseholds}>
              Tạo từ Hộ dân →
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

      <StatTiles
        label="Nhóm cơ sở"
        items={[
          ...GROUPS.map(g => ({ key: g.code || 'ALL', label: g.label, value: count(g.code) ?? null })),
          {
            key: 'LICENSE',
            label: 'Giấy phép hết / sắp hết hạn',
            value: summary?.license_due ?? null,
            tone: 'warning' as const,
            hint: `Cảnh báo trước ${summary?.licenseWarningDays ?? 30} ngày`,
          },
        ]}
        selected={[group || 'ALL', ...(due ? ['LICENSE'] : [])]}
        onSelect={(_key, toggled) => {
          if (toggled === 'LICENSE') setDue(!due);
          else setGroup(toggled === 'ALL' ? '' : (toggled as 'CONDITIONAL' | 'OTHER'));
          setPage(0);
        }}
      />
      <p className="facility-hint">Thêm cơ sở mới ở Danh sách hộ dân, chọn loại hình cơ sở.</p>
      <div className={`roster-workspace${wide ? '' : ' roster-workspace--drawer'}${wide && selected ? ' has-selection' : ''}`}>
        <div className="roster-list-pane" aria-label="Danh sách cơ sở">
          <section>
            <div className="roster-actions roster-filter-bar roster-filter-bar--sheet" {...phoneFilters.barProps}>
              {phoneFilters.toggle}
              <label className="roster-filter-search">
                Tìm tên cơ sở, địa chỉ, chủ cơ sở, số giấy phép
                <input
                  type="search"
                  placeholder="Tìm tên cơ sở, ngành nghề, địa chỉ…"
                  value={search}
                  maxLength={100}
                  onChange={e => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                />
              </label>
              {!phoneFilters.open && foldedFilterControls}
            </div>
            {phoneFilters.sheet(phoneFilters.open ? foldedFilterControls : null, { onReset: resetFoldedFilters })}
            <div className="roster-table">
              <table>
                <thead>
                  <tr>
                    <th className="roster-num roster-col-desktop">STT</th>
                    <th>Tên cơ sở</th>
                    <th>Loại hình / ngành nghề</th>
                    <th>Địa chỉ</th>
                    <th className="roster-col-desktop">Chủ / người đại diện</th>
                    <th className="roster-col-desktop">Số giấy phép</th>
                    <th className="roster-col-desktop">Hạn giấy phép</th>
                    <th className="roster-num roster-col-desktop">Nhân viên</th>
                    <th className="roster-num roster-col-desktop">Vi phạm</th>
                    <th>Cảnh báo</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((f, index) => {
                    const tabletMeta = [
                      f.representative_name ? `Chủ: ${f.representative_name}` : null,
                      f.license_number ? `GP ${f.license_number}` : null,
                      f.license_expiry_on ? `Hạn ${displayDay(f.license_expiry_on)}` : null,
                      `${f.employee_count ?? 0} NV`,
                      Number(f.violation_count) > 0 ? `${f.violation_count} VP` : null,
                    ].filter(Boolean);
                    return (
                      <tr key={f.id} className="roster-table-row" data-selected={selected?.id === f.id} onClick={() => void open(f.id)}>
                        <td data-label="STT" className="roster-num roster-col-desktop">
                          {(page * pageSize + index + 1).toLocaleString('vi-VN')}
                        </td>
                        <td className="roster-cell-identity">
                          <button
                            className="roster-row-link"
                            onClick={e => {
                              e.stopPropagation();
                              void open(f.id);
                            }}
                          >
                            {f.business_name || 'Chưa có tên'}
                          </button>
                          {tabletMeta.length > 0 && (
                            <div className="roster-tablet-meta">
                              {tabletMeta.map((part, partIndex) => (
                                <span key={partIndex}>{part}</span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td data-label="Loại hình">
                          {typeLabel(f.type)}
                          {f.business_category ? <span className="roster-subline"> · {f.business_category}</span> : null}
                        </td>
                        <td data-label="Địa chỉ" className="roster-cell-address">
                          {f.raw_address}
                          {allHamlets && f.hamlet_name ? <span className="roster-hamlet-tag"> · {f.hamlet_name}</span> : null}
                        </td>
                        <td data-label="Chủ / đại diện" className="roster-col-desktop">
                          {f.representative_name || '—'}
                        </td>
                        <td data-label="Số giấy phép" className="roster-col-desktop">
                          {f.license_number || '—'}
                        </td>
                        <td data-label="Hạn giấy phép" className="roster-col-desktop">
                          {f.license_expiry_on ? displayDay(f.license_expiry_on) : '—'}
                        </td>
                        <td data-label="Nhân viên" className="roster-num roster-col-desktop">
                          {f.employee_count}
                        </td>
                        <td data-label="Vi phạm" className="roster-num roster-col-desktop">
                          {f.violation_count}
                        </td>
                        <td data-label="Cảnh báo">
                          <span className="subject-badges">
                            <LicenseBadges facility={f} />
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
                <strong>Không có cơ sở phù hợp trong bộ lọc hiện tại.</strong>
                {(group !== '' || due || type !== '' || search.trim() !== '') &&
                  (summary?.conditional ?? 0) + (summary?.other ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setGroup('');
                        setDue(false);
                        setType('');
                        setSearch('');
                        setPage(0);
                      }}
                    >
                      Xem tất cả ({((summary?.conditional ?? 0) + (summary?.other ?? 0)).toLocaleString('vi-VN')} cơ sở)
                    </button>
                  )}
              </div>
            )}
            <div className="roster-actions roster-pagination-bar">
              <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                Trang trước
              </button>
              <span>
                Trang {(page + 1).toLocaleString('vi-VN')}/{pages.toLocaleString('vi-VN')} · {total.toLocaleString('vi-VN')} cơ sở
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
