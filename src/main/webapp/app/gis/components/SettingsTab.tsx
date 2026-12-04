import React, { useState, useEffect } from 'react';
import { PageHeader } from '../../shared/ui';
import { User, Moon, Sun, Monitor, Database, CheckCircle, Save } from 'lucide-react';
import { OfficerProfile } from '../types';
import { FormCheckSummary, useFormCheck } from './useFormCheck';

export interface SettingsTabProps {
  officer: OfficerProfile;
  assignedTerritory?: string;
  onUpdateOfficer: (updated: Partial<OfficerProfile>) => Promise<void>;
  isServerConnected?: boolean;
  backendStatus?: 'checking' | 'online' | 'offline';
  theme?: 'light' | 'dark';
  onSetTheme?: (theme: 'light' | 'dark') => void;
}

const normalizeCompare = (value?: string): string => (value ?? '').normalize('NFC').trim().toLowerCase();

export const SettingsTab: React.FC<SettingsTabProps> = ({
  officer,
  assignedTerritory,
  onUpdateOfficer,
  backendStatus = 'checking',
  theme = 'light',
  onSetTheme,
}) => {
  const settingsCheck = useFormCheck('settings-form-errors');
  const [officerName, setOfficerName] = useState(officer.officerName);
  const [rank, setRank] = useState(officer.rank);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  useEffect(() => {
    setOfficerName(officer.officerName);
    setRank(officer.rank);
  }, [officer.username, officer.officerName, officer.rank]);

  const trimmedUnit = officer.unit?.trim() ?? '';
  const trimmedTerritory = assignedTerritory?.trim() ?? '';
  const trimmedPermissions = officer.permissions?.trim() ?? '';
  const permissionsRepeatsRank =
    trimmedPermissions.length > 0 &&
    officer.rank?.trim().length > 0 &&
    normalizeCompare(trimmedPermissions) === normalizeCompare(officer.rank);
  const territoryDisplay =
    trimmedTerritory || (assignedTerritory === undefined && trimmedPermissions && !permissionsRepeatsRank ? trimmedPermissions : '');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSavedSuccess(false);
    setSaveError('');
    try {
      await onUpdateOfficer({
        officerName,
        rank,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch {
      setSaveError('Không thể lưu vào database. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const readonlyInputClass =
    'w-full min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] rounded-lg text-[var(--gis-muted,#526170)] cursor-not-allowed text-sm [@media(pointer:coarse)]:text-base';
  const editableInputClass =
    'w-full min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] px-3 py-2 bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] text-[var(--gis-text,#172c35)] text-sm [@media(pointer:coarse)]:text-base transition-colors';

  return (
    <div className="space-y-4 sm:space-y-6 max-w-5xl mx-auto">
      <PageHeader title="Cài đặt" count="Hồ sơ cán bộ và tùy chọn hiển thị trên thiết bị này" />

      {savedSuccess && (
        <div
          role="status"
          className="p-3.5 sm:p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/70 rounded-xl text-emerald-900 dark:text-emerald-200 text-sm font-semibold flex items-center gap-2"
        >
          <CheckCircle aria-hidden="true" className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
          <span>Đã lưu thông tin cán bộ.</span>
        </div>
      )}

      {saveError && (
        <p
          role="alert"
          className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700/70 text-sm font-medium text-rose-900 dark:text-rose-200"
        >
          {saveError}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Account Card */}
        <div
          id="account-card"
          className="bg-[var(--gis-surface,#ffffff)] p-4 sm:p-6 rounded-xl border border-[var(--gis-border,#dce3e6)] space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[var(--gis-border,#dce3e6)]">
            <h3 id="account-title" className="gis-panel-title text-[var(--gis-text,#172c35)] flex items-center gap-2">
              <User aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)]" />
              <span>Thông tin tài khoản</span>
            </h3>
          </div>

          <form
            noValidate
            onSubmit={settingsCheck.guard(handleSave)}
            onChange={settingsCheck.onFieldChange}
            className="space-y-3.5 sm:space-y-4 text-sm"
          >
            <FormCheckSummary id="settings-form-errors" problems={settingsCheck.problems} summaryRef={settingsCheck.summaryRef} />
            <div>
              <label htmlFor="settings-username" className="block text-[var(--gis-text,#172c35)] font-semibold mb-1 text-sm">
                Tài khoản đăng nhập (Hệ thống điều hành):
              </label>
              <input
                id="settings-username"
                type="text"
                disabled
                value={officer.username}
                className={`${readonlyInputClass} tabular-nums`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="settings-rank" className="block text-[var(--gis-text,#172c35)] font-semibold mb-1 text-sm">
                  Cấp bậc / Chức vụ:
                </label>
                <input
                  id="settings-rank"
                  type="text"
                  value={rank}
                  onChange={e => setRank(e.target.value)}
                  className={`${editableInputClass} font-semibold`}
                />
              </div>
              <div>
                <label htmlFor="settings-badge" className="block text-[var(--gis-text,#172c35)] font-semibold mb-1 text-sm">
                  Số hiệu CAND:
                </label>
                <input
                  id="settings-badge"
                  type="text"
                  disabled
                  value={officer.badgeNumber}
                  className={`${readonlyInputClass} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="settings-name" className="block text-[var(--gis-text,#172c35)] font-semibold mb-1 text-sm">
                Họ và tên cán bộ CSKV:
              </label>
              <input
                id="settings-name"
                type="text"
                value={officerName}
                onChange={e => setOfficerName(e.target.value)}
                className={`${editableInputClass} font-semibold`}
              />
            </div>

            {trimmedUnit && (
              <div>
                <label htmlFor="settings-unit" className="block text-[var(--gis-text,#172c35)] font-semibold mb-1 text-sm">
                  Đơn vị công tác:
                </label>
                <input id="settings-unit" type="text" disabled value={trimmedUnit} className={`${readonlyInputClass} font-medium`} />
              </div>
            )}

            {/* Shown only when the user carries real territory or non-rank scope info. */}
            {territoryDisplay && (
              <div>
                <p className="block text-[var(--gis-text,#172c35)] font-semibold mb-1 text-sm">Phân quyền địa bàn được cấp:</p>
                <div className="p-3 bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] rounded-lg text-[var(--gis-text,#172c35)] font-semibold leading-relaxed text-sm">
                  {territoryDisplay}
                </div>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="gis-btn-primary w-full min-h-[44px] py-2.5 px-4 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <Save aria-hidden="true" className="w-4 h-4" />
                <span>{saving ? 'Đang lưu...' : 'Cập nhật thông tin cán bộ'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Appearance Card */}
        <div
          id="appearance-card"
          className="bg-[var(--gis-surface,#ffffff)] p-4 sm:p-6 rounded-xl border border-[var(--gis-border,#dce3e6)] space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[var(--gis-border,#dce3e6)]">
            <h3 id="appearance-title" className="gis-panel-title text-[var(--gis-text,#172c35)] flex items-center gap-2">
              <Monitor aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)]" />
              <span>Tùy chọn giao diện</span>
            </h3>
          </div>

          <div className="space-y-4 text-sm">
            {/* Dark Mode / Light Mode Theme Selector */}
            <div className="p-3.5 sm:p-4 rounded-lg bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                  <Monitor aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)]" />
                  <span>Chế độ giao diện (Sáng / Tối):</span>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-on-selected,#153c2c)] border border-[var(--gis-border,#dce3e6)]">
                  {theme === 'dark' ? 'Đang bật: Chế độ Tối' : 'Đang bật: Chế độ Sáng'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {/* Light Mode Option */}
                <button
                  type="button"
                  id="theme-select-light"
                  aria-pressed={theme === 'light'}
                  onClick={() => onSetTheme && onSetTheme('light')}
                  className={`min-h-[44px] p-3 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                    theme === 'light'
                      ? 'bg-[var(--gis-selected,#e8f1ec)] border-[var(--gis-primary,#1c4e3a)] text-[var(--gis-text,#172c35)]'
                      : 'bg-[var(--gis-surface,#ffffff)] border-[var(--gis-border,#dce3e6)] hover:border-[var(--gis-control-border,#84939c)] text-[var(--gis-text,#172c35)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Sun aria-hidden="true" className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                    {theme === 'light' && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--gis-primary,#1c4e3a)] text-[var(--gis-on-primary,#ffffff)]">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-semibold text-[var(--gis-text,#172c35)] text-sm">Chế độ Sáng (Light)</div>
                    <div className="text-xs text-[var(--gis-muted,#526170)] mt-1 leading-snug">
                      Độ tương phản cao, tối ưu hiển thị ngoài trời nắng khi CSKV đi tuần tra, kiểm tra thực địa.
                    </div>
                  </div>
                </button>

                {/* Dark Mode Option */}
                <button
                  type="button"
                  id="theme-select-dark"
                  aria-pressed={theme === 'dark'}
                  onClick={() => onSetTheme && onSetTheme('dark')}
                  className={`min-h-[44px] p-3 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                    theme === 'dark'
                      ? 'bg-[var(--gis-selected,#17362b)] border-[var(--gis-accent-text,#a7dfbd)] text-[var(--gis-text,#edf3f7)]'
                      : 'bg-[var(--gis-surface,#ffffff)] border-[var(--gis-border,#dce3e6)] hover:border-[var(--gis-control-border,#84939c)] text-[var(--gis-text,#172c35)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Moon aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)] shrink-0" />
                    {theme === 'dark' && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--gis-primary,#1c4e3a)] text-[var(--gis-on-primary,#ffffff)]">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-semibold text-[var(--gis-text,#172c35)] text-sm">Chế độ Tối (Dark)</div>
                    <div className="text-xs text-[var(--gis-muted,#526170)] mt-1 leading-snug">
                      Dịu mắt, bảo vệ thị lực trong môi trường thiếu sáng hoặc khi trực ca đêm tại địa bàn.
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Server & Security Status */}
            <div className="p-3.5 rounded-lg bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)]">
              <div className="font-semibold flex items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2">
                  <Database aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)]" />
                  <span>Kết nối máy chủ</span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${
                    backendStatus === 'online'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/70'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-700/70'
                  }`}
                >
                  {backendStatus === 'online' ? 'Đang kết nối' : backendStatus === 'offline' ? 'Mất kết nối' : 'Đang kiểm tra'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
