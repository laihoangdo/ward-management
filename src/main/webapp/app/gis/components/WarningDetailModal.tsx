import React, { useState } from 'react';
import { AlertTriangle, Send, CheckCircle2, MapPin, Store, ShieldAlert, Ban, Lock, AlertOctagon, FileCheck, FileText } from 'lucide-react';
import { HouseholdFacility, SecurityAlert, AppUser, DocumentRecord } from '../types';
import { resolveSecurityAlert, addIpToBlacklist } from '../services/authService';
import { Pagination } from './Pagination';
import { ResponsiveDialog } from '../../shared/ui';

interface WarningDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  households: HouseholdFacility[];
  onSelectHousehold: (household: HouseholdFacility) => void;
  securityAlerts?: SecurityAlert[];
  documents?: DocumentRecord[];
  onOpenExpiringDocuments?: () => void;
  currentUser?: AppUser;
  onAlertResolved?: (alertId: string) => void;
  onIpBlacklisted?: (ip: string) => void;
}

const EMPTY_ALERTS: SecurityAlert[] = [];
const EMPTY_DOCUMENTS: DocumentRecord[] = [];

export const WarningDetailModal: React.FC<WarningDetailModalProps> = ({
  isOpen,
  onClose,
  households,
  onSelectHousehold,
  securityAlerts = EMPTY_ALERTS,
  documents = EMPTY_DOCUMENTS,
  onOpenExpiringDocuments,
  currentUser,
  onAlertResolved,
  onIpBlacklisted,
}) => {
  const canViewSecurity = currentUser?.role === 'superadmin';
  const warningHouseholds = households.filter(h => h.status === 'warning');
  const expiringDocuments = React.useMemo(() => documents.filter(d => d.status === 'expiring_soon' || d.status === 'expired'), [documents]);
  const [remindedList, setRemindedList] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'security' | 'licenses'>(canViewSecurity ? 'security' : 'licenses');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolveNotes, setResolveNotes] = useState<string>('');
  const [blockingIp, setBlockingIp] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Local state for alerts to give instant feedback
  const [localAlerts, setLocalAlerts] = useState<SecurityAlert[]>(securityAlerts);

  React.useEffect(() => {
    if (!canViewSecurity && activeTab === 'security') {
      setActiveTab('licenses');
    }
  }, [canViewSecurity, activeTab]);

  // Pagination states with 10/20/50 format
  const [licensePage, setLicensePage] = useState<number>(1);
  const [licensePageSize, setLicensePageSize] = useState<number>(10);
  const [alertPage, setAlertPage] = useState<number>(1);
  const [alertPageSize, setAlertPageSize] = useState<number>(10);

  React.useEffect(() => {
    setLicensePage(1);
  }, [warningHouseholds.length, licensePageSize]);

  React.useEffect(() => {
    setAlertPage(1);
  }, [localAlerts.length, alertPageSize]);

  const paginatedLicenses = React.useMemo(() => {
    const start = (licensePage - 1) * licensePageSize;
    return warningHouseholds.slice(start, start + licensePageSize);
  }, [warningHouseholds, licensePage, licensePageSize]);

  const paginatedAlerts = React.useMemo(() => {
    const start = (alertPage - 1) * alertPageSize;
    return localAlerts.slice(start, start + alertPageSize);
  }, [localAlerts, alertPage, alertPageSize]);

  React.useEffect(() => {
    setLocalAlerts(prev => (prev.length === 0 && securityAlerts.length === 0 ? prev : securityAlerts));
  }, [securityAlerts]);

  const handleRemind = (id: string) => {
    if (!remindedList.includes(id)) {
      setRemindedList(prev => [...prev, id]);
    }
  };

  const handleConfirmResolve = async (alert: SecurityAlert) => {
    if (!currentUser) {
      setFeedbackMsg('Không xác định được người dùng. Vui lòng đăng nhập lại.');
      return;
    }
    const adminUser = currentUser;

    setResolvingId(alert.id);
    try {
      await resolveSecurityAlert(alert.id, adminUser, resolveNotes || 'Đã xác minh và hoàn tất xử lý');

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const timeStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      setLocalAlerts(prev =>
        prev.map(a =>
          a.id === alert.id
            ? {
                ...a,
                resolved: true,
                resolvedAt: timeStr,
                resolvedBy: `${adminUser.rank} ${adminUser.fullName} (ID: ${adminUser.id})`,
                resolvedNotes: resolveNotes || 'Đã xác minh và hoàn tất xử lý',
              }
            : a,
        ),
      );

      setFeedbackMsg(`Đã xác nhận hoàn tất xử lý cảnh báo ${alert.id} và tự động lưu Audit Log hệ thống!`);
      setTimeout(() => setFeedbackMsg(null), 3500);

      if (onAlertResolved) {
        onAlertResolved(alert.id);
      }
      setResolveNotes('');
    } catch (err: any) {
      setFeedbackMsg('Lỗi khi giải quyết cảnh báo: ' + err.message);
    } finally {
      setResolvingId(null);
    }
  };

  const handleQuickBlacklist = async (alert: SecurityAlert) => {
    if (!alert.sourceIp) return;
    if (!currentUser) {
      setFeedbackMsg('Không xác định được người dùng. Vui lòng đăng nhập lại.');
      return;
    }
    const adminUser = currentUser;

    setBlockingIp(alert.sourceIp);
    try {
      await addIpToBlacklist(
        alert.sourceIp,
        `Chặn khẩn cấp từ cảnh báo ${alert.id}: ${alert.title}`,
        adminUser,
        alert.id,
        `Tự động chặn tường lửa cho IP ${alert.sourceIp}`,
      );
      setFeedbackMsg(`Đã đưa địa chỉ IP ${alert.sourceIp} vào Blacklist để chặn truy cập API và ứng dụng ngay lập tức!`);
      setTimeout(() => setFeedbackMsg(null), 3500);
      if (onIpBlacklisted) {
        onIpBlacklisted(alert.sourceIp);
      }
    } catch (err: any) {
      setFeedbackMsg('Lỗi khi chặn IP: ' + err.message);
    } finally {
      setBlockingIp(null);
    }
  };

  const effectiveTab: 'security' | 'licenses' = canViewSecurity ? activeTab : 'licenses';
  const licenseAlertCount = warningHouseholds.length + expiringDocuments.length;
  const unresolvedCount = canViewSecurity ? localAlerts.filter(a => !a.resolved).length + licenseAlertCount : licenseAlertCount;

  return (
    <ResponsiveDialog
      open={isOpen}
      onClose={onClose}
      size="lg"
      closeLabel="Đóng cảnh báo"
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {canViewSecurity ? (
            <ShieldAlert aria-hidden="true" className="w-5 h-5 text-red-700 dark:text-rose-400 shrink-0" />
          ) : (
            <AlertTriangle aria-hidden="true" className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
          )}
          <span>{canViewSecurity ? 'Trung tâm cảnh báo an ninh & giám sát địa bàn' : 'Cảnh báo giấy phép cơ sở địa bàn'}</span>
          {unresolvedCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[12px] font-bold tabular-nums">
              {unresolvedCount} cần xử lý
            </span>
          )}
        </span>
      }
      subtitle={
        canViewSecurity
          ? 'Xác minh cảnh báo cơ sở dữ liệu, chặn IP nghi vấn & đôn đốc giấy phép an ninh'
          : 'Theo dõi và đôn đốc gia hạn giấy phép an ninh trật tự, PCCC tại các cơ sở trên địa bàn'
      }
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] text-[var(--gis-muted,#526170)]">
            {canViewSecurity ? 'Hệ thống An ninh Địa bàn CAND - Bảo mật 24/7' : 'Theo dõi giấy phép ANTT & PCCC địa bàn'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white font-semibold rounded-lg text-xs min-h-[40px] cursor-pointer"
          >
            Đóng bảng cảnh báo
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Tab switch (Super Admin only per Decision 3A) */}
        {canViewSecurity && (
          <div className="flex flex-wrap gap-1 border-b border-[var(--gis-border,#dce3e6)] -mx-4 px-4 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`py-2 px-3.5 text-xs font-bold border-b-2 rounded-t-lg flex items-center gap-1.5 transition-colors cursor-pointer min-h-[40px] ${
                effectiveTab === 'security'
                  ? 'border-red-600 text-red-700 dark:text-rose-300 bg-[var(--gis-surface-soft,#f1f5f3)]'
                  : 'border-transparent text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)]'
              }`}
            >
              <ShieldAlert aria-hidden="true" className="w-3.5 h-3.5 text-red-600 dark:text-rose-400" />
              Cảnh báo an ninh & Database ({localAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('licenses')}
              className={`py-2 px-3.5 text-xs font-bold border-b-2 rounded-t-lg flex items-center gap-1.5 transition-colors cursor-pointer min-h-[40px] ${
                effectiveTab === 'licenses'
                  ? 'border-amber-600 text-amber-800 dark:text-amber-300 bg-[var(--gis-surface-soft,#f1f5f3)]'
                  : 'border-transparent text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)]'
              }`}
            >
              <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Cảnh báo giấy phép cơ sở ({licenseAlertCount})
            </button>
          </div>
        )}

        {/* Feedback Alert */}
        {canViewSecurity && feedbackMsg && (
          <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* Tab Content: Security Alerts (Super Admin only) */}
        {canViewSecurity && effectiveTab === 'security' && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-[var(--gis-surface-soft,#f1f5f3)] rounded-lg border border-[var(--gis-border,#dce3e6)] text-[var(--gis-muted,#526170)] text-[12px] leading-relaxed flex items-start gap-2">
              <Lock aria-hidden="true" className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Chính sách Bảo mật CAND:</strong> Quản trị viên sau khi kiểm tra nhật ký truy vấn bất thường cần nhấn{' '}
                <strong>"Đã xác minh & Xử lý xong"</strong> để hoàn tất quy trình an ninh. Hệ thống sẽ tự động ghi nhật ký Audit Log bảo mật
                kèm chữ ký định danh.
              </div>
            </div>

            {localAlerts.length === 0 ? (
              <p className="text-sm text-[var(--gis-muted,#526170)] m-0">Hiện chưa có cảnh báo an ninh nào.</p>
            ) : (
              <div className="space-y-3.5">
                {paginatedAlerts.map(alert => (
                  <div
                    key={alert.id}
                    className={`p-4 rounded-xl border transition-colors space-y-3 ${
                      alert.resolved
                        ? 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] opacity-90'
                        : alert.severity === 'critical'
                          ? 'bg-red-50/70 dark:bg-rose-950/30 border-red-300 dark:border-rose-800'
                          : alert.severity === 'high'
                            ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                            : 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[12px] font-bold ${
                              alert.severity === 'critical'
                                ? 'bg-red-700 text-white'
                                : alert.severity === 'high'
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-blue-700 text-white'
                            }`}
                          >
                            {alert.severity}
                          </span>
                          <span className="font-mono text-xs font-bold text-[var(--gis-text,#172c35)]">Mã sự cố: {alert.id}</span>

                          {/* Resolved Status Badge */}
                          {alert.resolved ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-[12px] font-bold flex items-center gap-1">
                              <CheckCircle2 aria-hidden="true" className="w-3 h-3" />
                              Đã xác minh & Xử lý xong
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 text-[12px] font-bold flex items-center gap-1">
                              <AlertOctagon aria-hidden="true" className="w-3 h-3" />
                              Chưa xử lý
                            </span>
                          )}
                        </div>

                        <h4 className="font-bold text-sm text-[var(--gis-text,#172c35)] pt-0.5 m-0">{alert.title}</h4>
                      </div>

                      <span className="text-[12px] tabular-nums text-[var(--gis-muted,#526170)] whitespace-nowrap">{alert.timestamp}</span>
                    </div>

                    <p className="text-[var(--gis-text,#172c35)] text-xs leading-relaxed bg-[var(--gis-surface,#ffffff)] p-2.5 rounded-lg border border-[var(--gis-border,#dce3e6)] m-0">
                      {alert.details}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px] text-[var(--gis-muted,#526170)] bg-[var(--gis-surface,#ffffff)] p-2.5 rounded border border-[var(--gis-border,#dce3e6)]">
                      <div>
                        IP nguồn: <strong className="font-mono text-rose-700 dark:text-rose-300">{alert.sourceIp}</strong>
                      </div>
                      <div>
                        Đối tượng: <strong className="text-[var(--gis-text,#172c35)]">{alert.attemptedEmailOrUser || 'Không rõ'}</strong>
                      </div>
                      <div>
                        Tài nguyên đích: <strong className="text-[var(--gis-text,#172c35)]">{alert.targetResource}</strong>
                      </div>
                      <div>
                        Email nhận cảnh báo: <strong className="text-blue-700 dark:text-blue-300">{alert.adminEmailTarget}</strong>
                      </div>
                    </div>

                    {/* Resolution Detail Stamp if resolved */}
                    {alert.resolved && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-[12px] space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <FileCheck aria-hidden="true" className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Biên bản hoàn tất xử lý sự cố an ninh:</span>
                        </div>
                        <div className="text-[12px]">
                          Thời gian giải quyết: <strong>{alert.resolvedAt || 'Vừa xong'}</strong>
                        </div>
                        {alert.resolvedBy && (
                          <div className="text-[12px]">
                            Cán bộ xác nhận: <strong>{alert.resolvedBy}</strong>
                          </div>
                        )}
                        {alert.resolvedNotes && <div className="text-[12px] italic">Ghi chú: "{alert.resolvedNotes}"</div>}
                      </div>
                    )}

                    {/* Actions for unresolved alerts */}
                    {!alert.resolved && (
                      <div className="pt-2 border-t border-[var(--gis-border,#dce3e6)] flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickBlacklist(alert)}
                          disabled={blockingIp === alert.sourceIp}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-rose-300 border border-rose-500/40 rounded-lg font-bold text-[12px] flex items-center gap-1.5 transition-colors cursor-pointer min-h-[40px]"
                        >
                          <Ban aria-hidden="true" className="w-3.5 h-3.5 text-rose-400" />
                          <span>{blockingIp === alert.sourceIp ? 'Đang chặn...' : `Thêm IP ${alert.sourceIp} vào Blacklist`}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleConfirmResolve(alert)}
                          disabled={resolvingId === alert.id}
                          className="px-3.5 py-1.5 bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white rounded-lg font-bold text-[12px] flex items-center gap-1.5 transition-colors cursor-pointer min-h-[40px]"
                        >
                          <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                          <span>{resolvingId === alert.id ? 'Đang ghi nhận...' : 'Đã xác minh & Xử lý xong'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {localAlerts.length > 0 && (
              <div className="pt-2">
                <Pagination
                  currentPage={alertPage}
                  totalItems={localAlerts.length}
                  pageSize={alertPageSize}
                  pageSizeOptions={[10, 20, 50]}
                  onPageChange={setAlertPage}
                  onPageSizeChange={setAlertPageSize}
                  itemLabel="cảnh báo an ninh"
                />
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Business License Warnings */}
        {effectiveTab === 'licenses' && (
          <div className="space-y-3.5 text-xs">
            <p className="text-[var(--gis-muted,#526170)] text-[12px] sm:text-xs leading-relaxed m-0">
              Theo quy định an ninh trật tự và PCCC, các cơ sở kinh doanh có điều kiện phải nộp hồ sơ gia hạn tối thiểu 15 ngày trước thời
              hạn hết hiệu lực.
            </p>

            {warningHouseholds.length === 0 && expiringDocuments.length === 0 ? (
              <p className="text-sm text-[var(--gis-muted,#526170)] p-3 rounded-lg bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] m-0">
                Hiện không có cơ sở nào có giấy phép cần đôn đốc.
              </p>
            ) : (
              <div className="space-y-3">
                {paginatedLicenses.map(h => {
                  const isReminded = remindedList.includes(h.id);
                  return (
                    <div
                      key={h.id}
                      className="p-3.5 sm:p-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Store aria-hidden="true" className="w-4 h-4 text-amber-800 dark:text-amber-300 shrink-0" />
                          <span className="font-bold text-xs sm:text-sm text-[var(--gis-text,#172c35)] truncate">
                            {h.businessName || h.ownerName}
                          </span>
                        </div>
                        {h.licenseExpiry && (
                          <span className="px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100 font-bold text-[12px] tabular-nums shrink-0">
                            Hạn: {h.licenseExpiry}
                          </span>
                        )}
                      </div>

                      <div className="text-[var(--gis-muted,#526170)] flex items-center gap-1 text-[12px] sm:text-xs">
                        <MapPin aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Số {h.houseNumber} {h.street}, {h.hamlet}
                        </span>
                      </div>

                      <div className="text-[var(--gis-muted,#526170)] flex flex-wrap items-center justify-between gap-2 text-[12px] sm:text-xs">
                        <span>
                          Đại diện: <strong className="text-[var(--gis-text,#172c35)]">{h.ownerName}</strong>
                        </span>
                        {h.ownerPhone && <span className="tabular-nums font-bold text-blue-700 dark:text-blue-300">{h.ownerPhone}</span>}
                      </div>

                      <div className="pt-2 border-t border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectHousehold(h);
                          }}
                          className="text-blue-700 dark:text-blue-300 hover:underline font-bold text-xs cursor-pointer min-h-[40px]"
                        >
                          Chi tiết hồ sơ &rarr;
                        </button>

                        <div className="flex items-center gap-2">
                          {isReminded ? (
                            <span className="text-emerald-700 dark:text-emerald-300 font-bold text-[12px] flex items-center gap-1">
                              <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                              Đã gửi đôn đốc
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRemind(h.id)}
                              className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold text-[12px] transition-colors flex items-center gap-1 min-h-[40px] cursor-pointer"
                            >
                              <Send aria-hidden="true" className="w-3 h-3" />
                              <span>Gửi nhắc hẹn</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {warningHouseholds.length > 0 && (
              <div className="pt-2">
                <Pagination
                  currentPage={licensePage}
                  totalItems={warningHouseholds.length}
                  pageSize={licensePageSize}
                  pageSizeOptions={[10, 20, 50]}
                  onPageChange={setLicensePage}
                  onPageSizeChange={setLicensePageSize}
                  itemLabel="cơ sở cảnh báo"
                />
              </div>
            )}

            {expiringDocuments.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--gis-border,#dce3e6)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="m-0 text-xs sm:text-sm font-bold text-[var(--gis-text,#172c35)] flex items-center gap-1.5">
                    <FileText aria-hidden="true" className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                    <span>Hồ sơ giấy tờ sắp hết hạn / quá hạn ({expiringDocuments.length})</span>
                  </h4>
                  {onOpenExpiringDocuments && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenExpiringDocuments();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white text-xs font-semibold min-h-[40px] cursor-pointer"
                    >
                      Mở Giấy tờ & ANTT
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {expiringDocuments.slice(0, 10).map(doc => (
                    <div
                      key={doc.id}
                      className="p-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-[var(--gis-text,#172c35)]">{doc.title}</div>
                        <div className="text-xs text-[var(--gis-muted,#526170)]">
                          {[doc.targetName, doc.address].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100 font-semibold text-xs tabular-nums shrink-0">
                        {doc.status === 'expired' ? 'Đã hết hạn' : 'Sắp hết hạn'}
                        {doc.expiryOn ? ` · ${doc.expiryOn}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ResponsiveDialog>
  );
};
