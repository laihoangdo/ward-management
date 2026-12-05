import React, { useState, useMemo, useEffect } from 'react';
import { PageHeader } from '../../shared/ui';
import { Building2, AlertTriangle, CheckCircle2, Store, User } from 'lucide-react';
import { HouseholdFacility } from '../types';
import { Pagination } from './Pagination';

interface AreasTabProps {
  households: HouseholdFacility[];
  onSelectHousehold: (household: HouseholdFacility) => void;
}

/** "Số 12 Đường A" when a house number exists; otherwise the street/address text alone. */
const householdAddress = (h: HouseholdFacility) => {
  const houseNumber = String(h.houseNumber ?? '').trim();
  const street = String(h.street ?? '').trim();
  return [houseNumber && `Số ${houseNumber}`, street].filter(Boolean).join(' ');
};

/** Long technical codes are shortened for display; the full code stays in the tooltip. */
const shortCode = (code: string) => (code.length > 16 ? `${code.slice(0, 12)}…` : code);

export const AreasTab: React.FC<AreasTabProps> = ({ households, onSelectHousehold }) => {
  const hamletList = useMemo(() => {
    const list = Array.from(new Set(households.map(h => h.hamlet).filter(Boolean))).sort();
    return list;
  }, [households]);

  const [selectedHamlet, setSelectedHamlet] = useState<string>(() => hamletList[0] || '');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedHamlet]);

  const activeList = useMemo(() => {
    return households.filter(h => h.hamlet === (selectedHamlet || hamletList[0]));
  }, [households, selectedHamlet, hamletList]);

  const paginatedHouses = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return activeList.slice(start, start + pageSize);
  }, [activeList, currentPage, pageSize]);

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      <PageHeader title="Khu vực & tuyến" count={`${hamletList.length} ấp · ${households.length} hộ & cơ sở đang theo dõi`} />

      {/* Dynamic Hamlet Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
        {hamletList.map(hamletName => {
          const hamletHouseholds = households.filter(h => h.hamlet === hamletName);
          const totalResidents = hamletHouseholds.reduce((acc, curr) => acc + (curr.residentsCount || 0), 0);
          const bizCount = hamletHouseholds.filter(h => h.type === 'business').length;
          const warningCount = hamletHouseholds.filter(h => h.status === 'warning' || h.status === 'alert').length;
          const isSelected = (selectedHamlet || hamletList[0]) === hamletName;

          return (
            <button
              type="button"
              key={hamletName}
              aria-pressed={isSelected}
              onClick={() => setSelectedHamlet(hamletName)}
              className={`gis-area-card flex flex-col h-full w-full min-h-[44px] text-left p-4 sm:p-5 rounded-lg border transition-colors cursor-pointer ${
                isSelected ? 'bg-accent border-primary' : 'bg-card border-border hover:border-input'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="gis-area-card-title text-foreground">{hamletName}</h3>
                  <div className="text-xs text-muted-foreground">Xã Bà Điểm, TP. Hồ Chí Minh</div>
                </div>
                {isSelected && (
                  <span className="shrink-0 whitespace-nowrap rounded-full border border-primary px-2 py-0.5 text-xs font-medium text-accent-text">
                    Đang xem
                  </span>
                )}
              </div>

              <dl className="my-3 grid grid-cols-3 items-stretch divide-x divide-border border-y border-border py-2.5">
                <div className="flex flex-col justify-between gap-1 px-2 first:pl-0 min-w-0">
                  <dt className="text-xs leading-snug text-muted-foreground">Hộ &amp; cơ sở</dt>
                  <dd className="m-0 text-lg leading-tight font-semibold tabular-nums text-foreground">
                    {hamletHouseholds.length.toLocaleString('vi-VN')}
                  </dd>
                </div>
                <div className="flex flex-col justify-between gap-1 px-2 min-w-0">
                  <dt
                    className="text-xs leading-snug text-muted-foreground"
                    title="Cộng số nhân khẩu ghi trên từng hộ; một người thuộc nhiều hộ được tính ở mỗi hộ"
                  >
                    Nhân khẩu theo hộ
                  </dt>
                  <dd className="m-0 text-lg leading-tight font-semibold tabular-nums text-foreground">
                    {totalResidents.toLocaleString('vi-VN')}
                  </dd>
                </div>
                <div className="flex flex-col justify-between gap-1 px-2 last:pr-0 min-w-0">
                  <dt className="text-xs leading-snug text-muted-foreground">Cơ sở KD</dt>
                  <dd className="m-0 text-lg leading-tight font-semibold tabular-nums text-foreground">
                    {bizCount.toLocaleString('vi-VN')}
                  </dd>
                </div>
              </dl>

              <div className="mt-auto space-y-1 text-xs text-muted-foreground">
                {warningCount > 0 ? (
                  <div className="flex items-center justify-between gap-2 text-amber-700 dark:text-amber-400 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Cần kiểm tra:</span>
                    </span>
                    <span className="tabular-nums whitespace-nowrap">{warningCount.toLocaleString('vi-VN')} vị trí</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400 font-medium">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Cảnh báo:</span>
                    </span>
                    <span className="whitespace-nowrap">Không có vị trí cần kiểm tra</span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* List of Houses in Selected Hamlet */}
      <div className="bg-card p-4 sm:p-6 rounded-xl sm:rounded-2xl border border-border space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-3 border-b border-border">
          <h3 className="gis-area-list-title text-foreground flex items-center gap-2">
            <Building2 className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              Hộ dân &amp; cơ sở tại {selectedHamlet || hamletList[0]}{' '}
              <span className="font-normal text-muted-foreground tabular-nums">({activeList.length})</span>
            </span>
          </h3>
          <span className="text-xs text-muted-foreground hidden sm:inline">Chọn một hộ để xem chi tiết hoặc chỉnh sửa</span>
        </div>

        {activeList.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">Chưa có dữ liệu hộ dân tại ấp này.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 items-stretch">
            {paginatedHouses.map(h => {
              const address = householdAddress(h);
              const name = (h.businessName || h.ownerName || '').trim();
              const code = String(h.code ?? '').trim();
              const phone = String(h.ownerPhone ?? '').trim();
              return (
                <button
                  type="button"
                  key={h.id}
                  onClick={() => onSelectHousehold(h)}
                  className="flex flex-col h-full min-h-[44px] text-left p-3.5 rounded-lg border border-border hover:border-input transition-colors cursor-pointer bg-card"
                >
                  <span className="line-clamp-2 text-sm font-semibold text-foreground break-words">
                    {address || <span className="font-normal text-muted-foreground">Chưa có địa chỉ</span>}
                  </span>
                  <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    {h.businessName ? (
                      <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{name || 'Chưa có tên chủ hộ'}</span>
                  </span>
                  {code && (
                    <span className="mt-1 truncate font-mono text-xs text-muted-foreground" title={code}>
                      Mã {shortCode(code)}
                    </span>
                  )}
                  <span className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-2 mt-2 text-xs text-muted-foreground">
                    <span className="tabular-nums whitespace-nowrap">{h.residentsCount ?? 0} nhân khẩu</span>
                    {phone && <span className="tabular-nums truncate">{phone}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        <Pagination
          currentPage={currentPage}
          totalItems={activeList.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[8, 12, 24, 48]}
        />
      </div>
    </div>
  );
};
