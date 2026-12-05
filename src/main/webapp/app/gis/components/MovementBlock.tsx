import React, { useEffect, useState } from 'react';
import { Section } from '../../shared/ui';
import { useHamletScope } from '../../shared/hamlet/HamletScopePicker';
import { fetchMovement, fetchMovementItems, Movement, MovementItem, MovementMetricKey, MovementPeriod } from '../services/movementApi';
import './MovementBlock.css';

const PERIODS: { key: MovementPeriod; label: string; current: string }[] = [
  { key: 'DAY', label: 'Ngày', current: 'hôm nay' },
  { key: 'WEEK', label: 'Tuần', current: '7 ngày gần nhất' },
  { key: 'MONTH', label: 'Tháng', current: '30 ngày gần nhất' },
];
const PAGE_SIZE = 30;
const numberFormat = new Intl.NumberFormat('vi-VN');
const status = (e: unknown) => (e as { response?: { status?: number } })?.response?.status;

/** Eight real counts as small bars; the current period is the darker last bar. Decorative: the numbers are in the row. */
const Bars = ({ series }: { series: number[] }) => {
  const max = Math.max(1, ...series);
  return (
    <svg className="movement-bars" viewBox="0 0 64 20" aria-hidden="true" focusable="false">
      {series.map((value, i) => {
        const height = value === 0 ? 1 : Math.max(2, Math.round((value / max) * 18));
        return <rect key={i} x={i * 8} y={20 - height} width={6} height={height} rx={1} data-current={i === series.length - 1} />;
      })}
    </svg>
  );
};

const Change = ({ now, before }: { now: number; before: number }) => {
  const diff = now - before;
  // Neutral colour on purpose: a rise or fall is for the officer to judge, not an alert.
  return <span className="movement-change">{diff === 0 ? '= 0' : `${diff > 0 ? '▲' : '▼'} ${numberFormat.format(Math.abs(diff))}`}</span>;
};

/**
 * "Biến động địa bàn": movements of the hamlet view per day, week or month, each with the previous period, eight-period bars and
 * the list of people behind the current figure.
 */
export function MovementBlock({ onOpenUnvisited }: { onOpenUnvisited: () => void }) {
  // Same hamlet view as the record screens (picked there); named in the note so it is not mistaken for the KPIs above.
  const scope = useHamletScope();
  const [period, setPeriod] = useState<MovementPeriod>('WEEK');
  const [data, setData] = useState<Movement | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'restricted' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState<MovementMetricKey | null>(null);
  const [page, setPage] = useState(0);
  const [list, setList] = useState<{ items: MovementItem[]; total: number } | null>(null);
  const [listError, setListError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    fetchMovement(period, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setState('ready');
      })
      .catch(e => {
        if (controller.signal.aborted) return;
        setState(status(e) === 403 ? 'restricted' : 'error');
      });
    return () => controller.abort();
  }, [period, retry, scope.key]);

  const current = data?.buckets[data.buckets.length - 1];
  useEffect(() => {
    if (!open || !current) return;
    const controller = new AbortController();
    setListError(false);
    fetchMovementItems(open, current.from, current.to, page, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setList(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setListError(true);
      });
    return () => controller.abort();
  }, [open, page, current?.from, current?.to]);

  const periodInfo = PERIODS.find(p => p.key === period) ?? PERIODS[1];
  const choosePeriod = (next: MovementPeriod) => {
    setPeriod(next);
    setOpen(null);
    setList(null);
    setPage(0);
  };
  const openList = (key: MovementMetricKey) => {
    setOpen(open === key ? null : key);
    setList(null);
    setPage(0);
  };
  const openMetric = data?.metrics.find(m => m.key === open);

  return (
    <Section
      className="movement-block"
      title="Biến động địa bàn"
      actions={
        <div className="movement-periods" role="group" aria-label="Kỳ thống kê">
          {PERIODS.map(p => (
            <button key={p.key} type="button" className="ui-chip" aria-pressed={period === p.key} onClick={() => choosePeriod(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
      }
    >
      <p className="movement-note">
        {scope.label ? `Phạm vi: ${scope.label}. ` : ''}So sánh {periodInfo.current} với kỳ trước. Chuyển đến/đi theo ngày ghi nhận trên hệ
        thống; tạm trú và thuê trọ theo ngày trên hồ sơ.
      </p>
      {state === 'restricted' && <p className="movement-note">Biến động địa bàn tính cho cán bộ được giao toàn ấp.</p>}
      {state === 'error' && (
        <div role="alert" className="movement-error">
          <span>Chưa tải được biến động địa bàn.</span>
          <button type="button" className="gis-btn-secondary" onClick={() => setRetry(value => value + 1)}>
            Thử lại
          </button>
        </div>
      )}
      {state === 'loading' && !data && (
        <p role="status" className="movement-note">
          Đang tải…
        </p>
      )}
      {data && state !== 'restricted' && state !== 'error' && (
        <ul className="movement-list" aria-busy={state === 'loading'}>
          {data.metrics.map(m => {
            const now = m.series[m.series.length - 1] ?? 0;
            const before = m.series[m.series.length - 2] ?? 0;
            return (
              <li key={m.key} className="movement-row" data-metric={m.key}>
                <span className="movement-label">{m.label}</span>
                <span className="movement-value">{numberFormat.format(now)}</span>
                <span className="movement-previous">kỳ trước {numberFormat.format(before)}</span>
                <Change now={now} before={before} />
                <Bars series={m.series} />
                <button
                  type="button"
                  className="movement-open"
                  aria-label={`Xem danh sách ${m.label.toLocaleLowerCase('vi-VN')}`}
                  aria-expanded={open === m.key}
                  onClick={() => openList(m.key)}
                >
                  Xem danh sách
                </button>
              </li>
            );
          })}
          <li className="movement-row" data-metric="UNVISITED">
            <span className="movement-label">Hộ chưa thăm {data.unvisitedDays} ngày</span>
            <span className="movement-value">{numberFormat.format(data.unvisited)}</span>
            <span className="movement-previous">số hiện tại</span>
            <span className="movement-change" />
            <span className="movement-bars" />
            <button type="button" className="movement-open" aria-label="Xem danh sách hộ chưa thăm" onClick={onOpenUnvisited}>
              Xem danh sách
            </button>
          </li>
        </ul>
      )}
      {openMetric && current && (
        <div className="movement-detail">
          <div className="movement-detail-head">
            <h3 className="gis-item-title">
              {openMetric.label} · {periodInfo.current}
              {list ? ` (${numberFormat.format(list.total)})` : ''}
            </h3>
            <button type="button" className="gis-btn-secondary" onClick={() => setOpen(null)}>
              Đóng
            </button>
          </div>
          {listError && <p role="alert">Chưa tải được danh sách. Bấm lại "Xem danh sách" để thử lại.</p>}
          {!list && !listError && <p role="status">Đang tải…</p>}
          {list && list.items.length === 0 && <p className="movement-note">Không có ai trong kỳ này.</p>}
          {list && list.items.length > 0 && (
            <>
              <table className="movement-table stack-table">
                <thead>
                  <tr>
                    <th>Họ tên</th>
                    <th>Hộ</th>
                    <th>Ngày</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map(item => (
                    <tr key={`${item.residentId ?? item.tenancyId}-${item.date}`}>
                      <td data-label="Họ tên">{item.fullName ?? 'Chưa rõ'}</td>
                      <td data-label="Hộ">{[item.householdCode, item.address].filter(Boolean).join(' · ') || '—'}</td>
                      <td data-label="Ngày" className="tabular-nums">
                        {item.date.split('-').reverse().join('/')}
                      </td>
                      <td data-label="Ghi chú">{item.detail ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="movement-pages">
                <button type="button" className="gis-btn-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Trang trước
                </button>
                <span>
                  Trang {page + 1}/{Math.max(1, Math.ceil(list.total / PAGE_SIZE))}
                </span>
                <button
                  type="button"
                  className="gis-btn-secondary"
                  disabled={(page + 1) * PAGE_SIZE >= list.total}
                  onClick={() => setPage(page + 1)}
                >
                  Trang sau
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </Section>
  );
}
