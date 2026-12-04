import React, { useCallback, useEffect, useState } from 'react';
import '../roster/roster.css';
import './subjects.css';
import type { AppUser } from '../gis/types';
import SubjectDetail, { DueBadges } from './SubjectDetail';
import SubjectForm from './SubjectForm';
import { ListExportActions } from '../roster/ListExport';
import {
  CATEGORIES,
  birthText,
  categoryLabel,
  categoryShort,
  displayDay,
  errorText,
  fetchSubject,
  fetchSubjects,
  fetchSummary,
  subjectAccess,
  type Row,
  type SubjectSummary,
} from './subjectModel';
import { useHamletScope } from '../roster/HamletScopePicker';
import { usePhoneFilters } from '../roster/usePhoneFilters';
import { DetailDrawer, DetailPane, PageHeader, StatTiles, useWideScreen } from '../shared/ui';

type Due = '' | 'MANAGEMENT' | 'SUMMON';

/** "Quản lý đối tượng": subjects of the selected hamlet by category, with management and interview deadlines. */
/** Subjects of the hamlet view picked above (one hamlet, the commune or all hamlets). */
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
  const [category, setCategory] = useState('');
  const [due, setDue] = useState<Due>('');
  const [status, setStatus] = useState('ACTIVE');
  const phoneFilters = usePhoneFilters(status === 'ACTIVE' ? 0 : 1);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(30);
  const [selected, setSelected] = useState<Row | null>(null);
  // Desktop (≥ 1024px): list and detail side by side like Danh sách hộ dân; tablet/phone keep the drawer.
  const wide = useWideScreen();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const political = summary?.canViewPolitical ?? access.political;
  const canManage = summary?.canManage ?? access.manage;
  const canExport = currentUser?.role === 'superadmin' || currentUser?.subAdminPermissions?.canExportReports === true;
  // Hides controls the user could not use; the server checks canRevealIdentity again and logs every full number shown.
  const canReveal = currentUser?.role === 'superadmin' || currentUser?.subAdminPermissions?.canRevealIdentity === true;

  const loadSummary = useCallback(() => {
    fetchSummary()
      .then(setSummary)
      .catch(e => setError(errorText(e)));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { status, page };
      if (category) params.category = category;
      if (due) params.due = due;
      if (search.trim()) params.search = search.trim();
      const data = await fetchSubjects(params);
      setItems(data.items);
      setTotal(data.total);
      setPageSize(data.pageSize || 30);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [category, due, status, search, page]);

  useEffect(loadSummary, [loadSummary]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const open = async (id: string) => {
    try {
      setSelected(await fetchSubject(id));
    } catch (e) {
      setError(errorText(e));
    }
  };
  const changed = (subject: Row) => {
    setSelected(subject);
    loadSummary();
    void load();
  };
  const closeDetail = () => setSelected(null);
  const pick = (next: { category?: string; due?: Due }) => {
    if (next.category !== undefined) setCategory(next.category);
    if (next.due !== undefined) setDue(next.due);
    setPage(0);
  };

  const visibleCategories = CATEGORIES.filter(c => political || c.code !== 'CT');
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const resetFoldedFilters = () => {
    setStatus('ACTIVE');
    setPage(0);
  };
  const foldedFilterControls = (
    <>
      <label className="roster-filter-select">
        Trạng thái
        <select
          value={status}
          onChange={e => {
            setStatus(e.target.value);
            setPage(0);
          }}
        >
          <option value="ACTIVE">Đang quản lý</option>
          <option value="ENDED">Đã kết thúc</option>
          <option value="ALL">Tất cả</option>
        </select>
      </label>
      {canExport && (
        <div className="roster-actions roster-list-export">
          <ListExportActions
            base="/api/subjects"
            fallbackName="danh-sach-doi-tuong.xlsx"
            fullIdentityOption={canReveal}
            params={{
              status,
              ...(category ? { category } : {}),
              ...(due ? { due } : {}),
              ...(search.trim() ? { search: search.trim() } : {}),
            }}
          />
        </div>
      )}
    </>
  );
  const detailTitle = selected?.full_name ?? 'Hồ sơ đối tượng';
  const detailSubtitle = selected ? `${categoryLabel(selected.category)}${selected.subgroup ? ` · ${selected.subgroup}` : ''}` : undefined;
  const detailBadge = selected ? <DueBadges subject={selected} /> : undefined;
  const detailBody = selected && (
    <SubjectDetail
      subject={selected}
      canManage={canManage}
      canRevealIdentity={canReveal}
      political={political}
      onChanged={changed}
      inDrawer
    />
  );

  return (
    <div className="roster-page roster-embedded subjects-page">
      <PageHeader
        title="Đối tượng"
        count={summary ? `${summary.active.toLocaleString('vi-VN')} đang quản lý` : undefined}
        scope={scopePicker}
        actions={
          canManage ? (
            <button className="roster-primary" onClick={() => setCreating(true)}>
              + Đưa vào diện quản lý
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
        label="Số liệu nhanh đối tượng"
        items={[
          { key: '', label: 'Đang quản lý', value: summary?.active ?? null },
          {
            key: 'MANAGEMENT',
            label: 'Hết / sắp hết hạn quản lý',
            value: summary?.managementDue ?? null,
            tone: 'warning',
            hint: `Cảnh báo trước ${summary?.managementWarningDays ?? 30} ngày`,
          },
          {
            key: 'SUMMON',
            label: 'Đến hạn gọi hỏi, răn đe',
            value: summary?.summonDue ?? null,
            tone: 'warning',
            hint: `Cảnh báo trước ${summary?.summonWarningDays ?? 7} ngày`,
          },
        ]}
        selected={due}
        onSelect={key => pick({ due: (key ?? '') as Due })}
      />
      <div className="subject-summary subject-categories" role="group" aria-label="Lọc theo hệ đối tượng">
        <button aria-pressed={category === ''} onClick={() => pick({ category: '' })}>
          <span className="subject-count">{summary?.active ?? '…'}</span> Tất cả
        </button>
        {visibleCategories.map(c => (
          <button key={c.code} aria-pressed={category === c.code} onClick={() => pick({ category: c.code })} title={c.label}>
            <span className="subject-count">{summary?.byCategory?.[c.code] ?? 0}</span> {c.short}
          </button>
        ))}
        {!political && <span className="subject-summary-note">Hệ chính trị được ẩn vì tài khoản chưa có quyền riêng.</span>}
      </div>
      <div className={`roster-workspace${wide ? '' : ' roster-workspace--drawer'}${wide && selected ? ' has-selection' : ''}`}>
        <div className="roster-list-pane" aria-label="Danh sách đối tượng">
          <section>
            <div className="roster-actions roster-filter-bar roster-filter-bar--sheet" {...phoneFilters.barProps}>
              {phoneFilters.toggle}
              <label className="roster-filter-search">
                Tìm họ tên hoặc số ĐDCN
                <input
                  type="search"
                  value={search}
                  maxLength={100}
                  placeholder="Họ tên, hoặc số giấy tờ (4 số trở lên)"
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
                    <th>Họ và tên</th>
                    <th className="roster-col-desktop">Ngày sinh</th>
                    <th className="roster-col-desktop">Số ĐDCN</th>
                    <th>Hệ</th>
                    <th>Địa chỉ</th>
                    <th className="roster-col-desktop">Đưa vào QL</th>
                    <th className="roster-col-desktop">Hạn QL</th>
                    <th className="roster-col-desktop">Gọi hỏi tiếp</th>
                    <th>Cảnh báo</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s, index) => {
                    const birth = birthText(s);
                    const tabletMeta = [
                      birth !== 'Chưa rõ' ? `Sinh ${birth}` : null,
                      s.identity_masked ? `ĐDCN ${s.identity_masked}` : null,
                      s.managed_until ? `Hạn QL ${displayDay(s.managed_until)}` : null,
                      s.status === 'ACTIVE' && s.next_summon_due ? `Gọi hỏi ${displayDay(s.next_summon_due)}` : null,
                    ].filter(Boolean);
                    return (
                      <tr key={s.id} className="roster-table-row" data-selected={selected?.id === s.id} onClick={() => void open(s.id)}>
                        <td data-label="STT" className="roster-num roster-col-desktop">
                          {(page * pageSize + index + 1).toLocaleString('vi-VN')}
                        </td>
                        <td className="roster-cell-identity">
                          <button
                            className="roster-row-link"
                            onClick={e => {
                              e.stopPropagation();
                              void open(s.id);
                            }}
                          >
                            {s.full_name}
                          </button>
                          {tabletMeta.length > 0 && (
                            <div className="roster-tablet-meta">
                              {tabletMeta.map((part, partIndex) => (
                                <span key={partIndex}>{part}</span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td data-label="Ngày sinh" className="roster-col-desktop">
                          {birth}
                        </td>
                        <td data-label="Số ĐDCN" className="roster-mono roster-col-desktop">
                          {s.identity_masked || '—'}
                        </td>
                        <td data-label="Hệ">
                          {categoryShort(s.category)}
                          {s.subgroup ? <span className="roster-subline"> · {s.subgroup}</span> : null}
                        </td>
                        <td data-label="Địa chỉ" className="roster-cell-address">
                          {s.address || 'Chưa gắn hộ'}
                          {allHamlets && s.hamlet_name ? <span className="roster-hamlet-tag"> · {s.hamlet_name}</span> : null}
                        </td>
                        <td data-label="Đưa vào QL" className="roster-col-desktop">
                          {displayDay(s.managed_from)}
                        </td>
                        <td data-label="Hạn QL" className="roster-col-desktop">
                          {s.managed_until ? displayDay(s.managed_until) : '—'}
                        </td>
                        <td data-label="Gọi hỏi tiếp" className="roster-col-desktop">
                          {s.status === 'ACTIVE' ? displayDay(s.next_summon_due) : '—'}
                        </td>
                        <td data-label="Cảnh báo">
                          <span className="subject-badges">
                            <DueBadges subject={s} />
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
            {!loading && items.length === 0 && <p>Không có đối tượng phù hợp trong địa bàn được giao.</p>}
            <div className="roster-actions roster-pagination-bar">
              <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                Trang trước
              </button>
              <span>
                Trang {(page + 1).toLocaleString('vi-VN')}/{pages.toLocaleString('vi-VN')} · {total.toLocaleString('vi-VN')} đối tượng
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
