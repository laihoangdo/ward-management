import { DiscardChangesDialog } from './DiscardChangesDialog';
import React, { useState, useEffect, useId, useRef } from 'react';
import { MapPin, Building, Home, Store, ShieldAlert } from 'lucide-react';
import { HouseholdCreateInput, ResidenceType } from '../types';
import { SearchableSelect } from './SearchableSelect';
import { fetchRbacAreas } from '../services/rbacApiService';
import { isCoordinateInBaDiem3dBoundary } from '../utils/household3dEligibility';
import { useUnsavedPageGuard } from '../utils/useUnsavedPageGuard';
import { RESIDENCE_TYPE_CONFIG } from '../utils/residenceUtils';
import { FormCheckSummary, useFormCheck } from './useFormCheck';
import { ResponsiveDialog } from '../../shared/ui';

const BADIEM_STREETS = [
  'Đường Phan Văn Hớn',
  'Đường Nguyễn Ảnh Thủ',
  'Đường Bà Điểm 4',
  'Đường Bà Điểm 5',
  'Đường Bà Điểm 6',
  'Đường Bà Điểm 7',
  'Đường Bà Điểm 8',
  'Đường Bà Điểm 12',
  'Đường Hưng Lân',
  'Đường Đông Lân - Hưng Lân',
  'Đường Quốc Lộ 1A',
  'Đường Quốc Lộ 22',
  'Đường Song Hành QL 22',
  'Đường Dương Công Khi',
  'Đường Nguyễn Thị Huê',
  'Đường Nguyễn Thị Thử',
];

interface AddHouseholdModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddHousehold: (newHousehold: HouseholdCreateInput) => Promise<boolean>;
  initialCoordinates?: [number, number] | null;
  allowedHamletIds?: number[];
}

export const AddHouseholdModal: React.FC<AddHouseholdModalProps> = ({
  isOpen,
  onClose,
  onAddHousehold,
  initialCoordinates,
  allowedHamletIds,
}) => {
  const addHouseholdCheck = useFormCheck('add-household-form-errors');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [coordinateError, setCoordinateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const locationRequestRef = useRef(0);
  useEffect(() => {
    setLocating(false);
    return () => {
      locationRequestRef.current += 1;
    };
  }, [isOpen]);
  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setCoordinateError('Thiết bị không hỗ trợ vị trí. Nhập tọa độ thực tế hoặc mở form từ điểm chọn trên bản đồ 3D.');
      return;
    }
    const request = ++locationRequestRef.current;
    setLocating(true);
    setCoordinateError(null);
    navigator.geolocation.getCurrentPosition(
      position => {
        if (request !== locationRequestRef.current) return;
        setLatitude(String(position.coords.latitude));
        setLongitude(String(position.coords.longitude));
        setLocating(false);
      },
      () => {
        if (request !== locationRequestRef.current) return;
        setCoordinateError('Không lấy được vị trí. Kiểm tra quyền vị trí hoặc nhập tọa độ thực tế.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };
  useEffect(() => {
    if (!isOpen) return;
    setLatitude(initialCoordinates ? String(initialCoordinates[0]) : '');
    setLongitude(initialCoordinates ? String(initialCoordinates[1]) : '');
    setCoordinateError(null);
  }, [isOpen, initialCoordinates]);
  const [areas, setAreas] = useState<{ id: number; name: string; hamletName: string }[]>([]);
  const availableAreas = allowedHamletIds ? areas.filter(area => allowedHamletIds.includes(area.id)) : areas;
  const [areaError, setAreaError] = useState('');
  const loadAreas = async () => {
    setAreaError('');
    try {
      setAreas(await fetchRbacAreas());
    } catch {
      setAreaError('Không tải được danh sách địa bàn. Vui lòng thử lại trước khi chọn ấp.');
    }
  };
  useEffect(() => {
    if (isOpen) void loadAreas();
  }, [isOpen]);
  const [houseNumber, setHouseNumber] = useState('');
  const [street, setStreet] = useState('');
  const [hamlet, setHamlet] = useState<string>('');
  const [hamletId, setHamletId] = useState<number | undefined>(undefined);
  const [neighborhoodGroup, setNeighborhoodGroup] = useState('');
  const [alley, setAlley] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [type, setType] = useState<'household' | 'business' | 'special_monitoring'>('household');
  const [residenceType, setResidenceType] = useState<ResidenceType>('Thường trú');
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [residentsCount, setResidentsCount] = useState<number | ''>('');
  const [maleCount, setMaleCount] = useState<number | ''>('');
  const [femaleCount, setFemaleCount] = useState<number | ''>('');
  const [above18Count, setAbove18Count] = useState<number | ''>('');
  const [under18Count, setUnder18Count] = useState<number | ''>('');
  const [notes, setNotes] = useState('');

  const [showDiscard, setShowDiscard] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const countMismatch =
    residentsCount !== '' &&
    ((maleCount !== '' && femaleCount !== '' && maleCount + femaleCount !== residentsCount) ||
      (above18Count !== '' && under18Count !== '' && above18Count + under18Count !== residentsCount));
  const dirty = Boolean(
    houseNumber ||
    street ||
    hamlet ||
    neighborhoodGroup ||
    alley ||
    ownerName ||
    ownerPhone ||
    businessName ||
    businessCategory ||
    notes ||
    residentsCount !== '' ||
    maleCount !== '' ||
    femaleCount !== '' ||
    above18Count !== '' ||
    under18Count !== '' ||
    type !== 'household' ||
    residenceType !== 'Thường trú' ||
    latitude !== (initialCoordinates ? String(initialCoordinates[0]) : '') ||
    longitude !== (initialCoordinates ? String(initialCoordinates[1]) : ''),
  );
  const resetForm = () => {
    setHouseNumber('');
    setStreet('');
    setHamlet('');
    setHamletId(undefined);
    setNeighborhoodGroup('');
    setAlley('');
    setOwnerName('');
    setOwnerPhone('');
    setBusinessName('');
    setBusinessCategory('');
    setNotes('');
    setResidentsCount('');
    setMaleCount('');
    setFemaleCount('');
    setAbove18Count('');
    setUnder18Count('');
    setType('household');
    setResidenceType('Thường trú');
    setSubmitError('');
    setCoordinateError(null);
  };
  const requestClose = () => {
    if (isSubmitting) return;
    if (dirty) setShowDiscard(true);
    else onClose();
  };
  useUnsavedPageGuard(isOpen && dirty);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || locating) return;
    locationRequestRef.current += 1;
    setSubmitError('');
    if (!houseNumber.trim() || !ownerName.trim() || !street.trim() || !hamlet.trim()) {
      setSubmitError('Nhập số nhà, chủ hộ, tuyến đường và ấp trước khi lưu.');
      return;
    }
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!latitude.trim() || !longitude.trim() || !isCoordinateInBaDiem3dBoundary(lat, lng)) {
      setCoordinateError('Nhập tọa độ hợp lệ trong ranh giới Bà Điểm hoặc chọn điểm trên bản đồ 3D.');
      document.getElementById('add-household-latitude')?.focus();
      return;
    }

    const newId = `HH-${Date.now().toString().slice(-4)}`;
    const newCode = `HK-BD-${Date.now().toString().slice(-4)}`;

    const newHousehold: HouseholdCreateInput = {
      id: newId,
      code: newCode,
      houseNumber: houseNumber.trim(),
      street,
      hamlet,
      hamletId,
      neighborhoodGroup: neighborhoodGroup.trim(),
      alley: alley.trim(),
      ownerName: ownerName.trim(),
      ownerPhone: ownerPhone.trim(),
      type,
      businessName: type === 'business' ? businessName.trim() : undefined,
      businessCategory: type === 'business' ? businessCategory.trim() : undefined,
      status: type === 'special_monitoring' ? 'alert' : type === 'business' ? 'business' : 'normal',
      residenceType,
      residentsCount: residentsCount === '' ? undefined : Number(residentsCount),
      maleCount: maleCount === '' ? undefined : Number(maleCount),
      femaleCount: femaleCount === '' ? undefined : Number(femaleCount),
      above18Count: above18Count === '' ? undefined : Number(above18Count),
      under18Count: under18Count === '' ? undefined : Number(under18Count),
      notes: notes.trim(),
      lastCheckedDate: new Date().toLocaleDateString('vi-VN'),
      officerInCharge: 'Cán bộ CSKV Xã Bà Điểm',
      coordinates: [lat, lng],
      coordinatesEstimated: false,
      gridPosition: { row: 4, col: 4 },
    };

    setIsSubmitting(true);
    try {
      if (await onAddHousehold(newHousehold)) {
        resetForm();
        onClose();
      } else setSubmitError('Chưa thể lưu hộ dân. Kiểm tra thông tin và thử lại.');
    } catch {
      setSubmitError('Không thể lưu hộ dân. Nội dung nhập được giữ lại để thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formId = useId();

  return (
    <ResponsiveDialog
      open={isOpen}
      onClose={requestClose}
      size="lg"
      title="Thêm hộ dân / Cơ sở mới"
      subtitle="Bổ sung vị trí quản lý thực địa trên địa bàn"
      closeLabel="Đóng biểu mẫu"
      preventClose={isSubmitting || showDiscard}
      closeDisabled={isSubmitting}
      className="gis-household-create-dialog"
      footer={
        <div className="w-full flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={requestClose}
            className="flex-1 sm:flex-initial px-4 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] hover:bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-text,#172c35)] border border-[var(--gis-border,#dce3e6)] font-semibold rounded-lg transition-colors min-h-[40px] cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isSubmitting || locating}
            className="flex-1 sm:flex-initial px-5 py-2 bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white font-semibold rounded-lg transition-colors min-h-[40px] cursor-pointer"
          >
            {isSubmitting ? 'Đang lưu...' : 'Lưu hồ sơ'}
          </button>
        </div>
      }
    >
      <DiscardChangesDialog
        open={showDiscard}
        onContinue={() => setShowDiscard(false)}
        onDiscard={() => {
          setShowDiscard(false);
          resetForm();
          onClose();
        }}
      />
      <form
        id={formId}
        noValidate
        onSubmit={addHouseholdCheck.guard(handleSubmit)}
        onChange={addHouseholdCheck.onFieldChange}
        className="space-y-3.5 sm:space-y-4 text-xs"
      >
        <FormCheckSummary id="add-household-form-errors" problems={addHouseholdCheck.problems} summaryRef={addHouseholdCheck.summaryRef} />
        <fieldset disabled={isSubmitting} className="contents">
          <p className="text-sm text-[var(--gis-muted,#526170)]">
            Các trường có dấu * là bắt buộc. Thông tin chưa xác định có thể để trống.
          </p>
          {submitError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-800 dark:text-red-200"
            >
              {submitError}
            </p>
          )}
          {areaError && (
            <div
              role="alert"
              className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 p-3 text-sm"
            >
              <p>{areaError}</p>
              <button
                type="button"
                onClick={() => void loadAreas()}
                className="rounded-lg border border-[var(--gis-control-border,#84939c)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] px-3 py-2 cursor-pointer"
              >
                Tải lại địa bàn
              </button>
            </div>
          )}
          <div>
            <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1">Phân loại quản lý</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setType('household')}
                aria-pressed={type === 'household'}
                className={`py-2 px-3 rounded-xl font-bold border transition-colors min-h-[40px] cursor-pointer ${
                  type === 'household'
                    ? 'bg-[var(--gis-primary,#1c4e3a)] text-white border-[var(--gis-primary,#1c4e3a)]'
                    : 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-border,#dce3e6)] hover:bg-[var(--gis-selected,#e8f1ec)]'
                }`}
              >
                <Home aria-hidden="true" className="inline-block w-4 h-4 mr-1" /> Hộ gia đình
              </button>
              <button
                type="button"
                onClick={() => setType('business')}
                aria-pressed={type === 'business'}
                className={`py-2 px-3 rounded-xl font-bold border transition-colors min-h-[40px] cursor-pointer ${
                  type === 'business'
                    ? 'bg-[var(--gis-primary,#1c4e3a)] text-white border-[var(--gis-primary,#1c4e3a)]'
                    : 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-border,#dce3e6)] hover:bg-[var(--gis-selected,#e8f1ec)]'
                }`}
              >
                <Store aria-hidden="true" className="inline-block w-4 h-4 mr-1" /> Cơ sở KD
              </button>
              <button
                type="button"
                onClick={() => setType('special_monitoring')}
                aria-pressed={type === 'special_monitoring'}
                className={`py-2 px-3 rounded-xl font-bold border transition-colors min-h-[40px] cursor-pointer ${
                  type === 'special_monitoring'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-border,#dce3e6)] hover:bg-[var(--gis-selected,#e8f1ec)]'
                }`}
              >
                <ShieldAlert aria-hidden="true" className="inline-block w-4 h-4 mr-1" /> Đối tượng chú ý
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div>
              <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-1">
                Số nhà *
              </label>
              <input
                id="add-household-field-1"
                type="text"
                required
                placeholder="VD: 156"
                value={houseNumber}
                onChange={e => setHouseNumber(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] border border-[var(--gis-control-border,#84939c)] rounded-xl focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] font-bold"
              />
            </div>
            <div>
              <SearchableSelect
                label="Tuyến đường"
                value={street}
                onChange={val => setStreet(val)}
                options={BADIEM_STREETS}
                placeholder="Chọn hoặc tìm tuyến đường..."
                searchPlaceholder="Tìm kiếm tuyến đường (VD: Phan Văn Hớn, QL 22...)"
                icon={<MapPin className="w-3.5 h-3.5 text-[var(--gis-accent-text,#1c4e3a)]" />}
                required
                allowCustom
              />
            </div>
            <div>
              <SearchableSelect
                label={allowedHamletIds ? 'Ấp được phân công *' : 'Ấp (51 ấp sau sáp nhập) *'}
                value={hamlet}
                onChange={val => {
                  setHamlet(val);
                  const matched = availableAreas.find(h => h.hamletName === val || h.name === val);
                  setHamletId(matched?.id);
                }}
                options={[...new Set(availableAreas.map(h => h.hamletName))]}
                placeholder="Chọn ấp trực thuộc Xã Bà Điểm..."
                searchPlaceholder="Tìm kiếm 51 ấp (VD: Bắc Lân, Xuân Thới Thượng 1...)"
                icon={<Building className="w-3.5 h-3.5 text-[var(--gis-accent-text,#1c4e3a)]" />}
                required
                allowCustom={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div>
              <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-2">
                Tổ dân phố
              </label>
              <select
                id="add-household-field-2"
                value={neighborhoodGroup}
                onChange={e => setNeighborhoodGroup(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-xl focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] font-semibold text-[var(--gis-text,#172c35)]"
              >
                <option value="">Chọn tổ dân phố nếu đã xác định</option>
                <option value="Tổ 1">Tổ 1</option>
                <option value="Tổ 2">Tổ 2</option>
                <option value="Tổ 3">Tổ 3</option>
                <option value="Tổ 4">Tổ 4</option>
                <option value="Tổ 5">Tổ 5</option>
                <option value="Tổ 6">Tổ 6</option>
                <option value="Tổ 7">Tổ 7</option>
                <option value="Tổ 8">Tổ 8</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-3">
                Hẻm / Vị trí nhà
              </label>
              <input
                id="add-household-field-3"
                type="text"
                placeholder="VD: Mặt tiền đường, Hẻm 418..."
                value={alley}
                onChange={e => setAlley(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] border border-[var(--gis-control-border,#84939c)] rounded-xl focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] font-medium"
              />
            </div>
            <div>
              <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-4">
                Khu vực CSKV phụ trách
              </label>
              <select
                id="add-household-field-4"
                disabled={!hamlet}
                value={hamletId ?? ''}
                onChange={e => {
                  const id = e.target.value ? Number(e.target.value) : undefined;
                  setHamletId(id);
                }}
                className="w-full px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-xl focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] text-[var(--gis-text,#172c35)] disabled:opacity-60"
              >
                <option value="">Chọn khu vực thuộc ấp đã chọn</option>
                {availableAreas
                  .filter(a => a.hamletName === hamlet)
                  .map(a => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.hamletName})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
            <div>
              <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-5">
                {type === 'business' ? 'Người đại diện cơ sở *' : 'Chủ hộ / Người đại diện *'}
              </label>
              <input
                id="add-household-field-5"
                type="text"
                required
                placeholder="Họ và tên..."
                value={ownerName}
                onChange={e => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] border border-[var(--gis-control-border,#84939c)] rounded-xl focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)]"
              />
            </div>
            <div>
              <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-6">
                Số điện thoại liên lạc
              </label>
              <input
                id="add-household-field-6"
                type="tel"
                placeholder="09xx..."
                value={ownerPhone}
                onChange={e => setOwnerPhone(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] border border-[var(--gis-control-border,#84939c)] rounded-xl focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] font-mono"
              />
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/35 p-3">
            <div className="mb-2 flex items-center gap-1 font-bold text-blue-800 dark:text-blue-200">
              <MapPin className="h-4 w-4" />
              Tọa độ vị trí hộ dân *
            </div>
            {!initialCoordinates && (
              <button
                type="button"
                disabled={locating}
                onClick={getCurrentLocation}
                className="mb-3 rounded-lg border border-blue-300 dark:border-blue-700 bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] px-3 py-2 text-sm font-semibold min-h-[40px] cursor-pointer"
              >
                {locating ? 'Đang lấy vị trí…' : 'Lấy vị trí hiện tại'}
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[var(--gis-text,#172c35)] font-semibold">
                Vĩ độ
                <input
                  id="add-household-latitude"
                  aria-invalid={Boolean(coordinateError)}
                  aria-describedby="add-household-coordinate-help"
                  type="number"
                  step="any"
                  required
                  value={latitude}
                  readOnly={!!initialCoordinates}
                  onChange={e => {
                    setLatitude(e.target.value);
                    setCoordinateError(null);
                  }}
                  className="mt-1 w-full rounded-lg border border-[var(--gis-control-border,#84939c)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] px-2 py-2 font-mono text-xs"
                />
              </label>
              <label className="text-[var(--gis-text,#172c35)] font-semibold">
                Kinh độ
                <input
                  aria-invalid={Boolean(coordinateError)}
                  aria-describedby="add-household-coordinate-help"
                  type="number"
                  step="any"
                  required
                  value={longitude}
                  readOnly={!!initialCoordinates}
                  onChange={e => {
                    setLongitude(e.target.value);
                    setCoordinateError(null);
                  }}
                  className="mt-1 w-full rounded-lg border border-[var(--gis-control-border,#84939c)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] px-2 py-2 font-mono text-xs"
                />
              </label>
            </div>
            <p id="add-household-coordinate-help" className="mt-1 text-xs text-[var(--gis-muted,#526170)]">
              {initialCoordinates
                ? 'Đã lấy trực tiếp từ điểm chọn trên bản đồ 3D.'
                : 'Kiểm tra vị trí thiết bị có trùng vị trí hộ dân trước khi lưu. Có thể nhập GPS hoặc mở form từ điểm chọn trên bản đồ 3D.'}
            </p>
            {coordinateError && (
              <p role="alert" className="mt-1 text-[12px] text-red-700 dark:text-red-300">
                {coordinateError}
              </p>
            )}
          </div>
          <div>
            <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1">Hình thức cư trú</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setResidenceType('Thường trú')}
                className={`py-2 px-2.5 rounded-xl font-bold border text-xs transition-colors flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer ${
                  residenceType === 'Thường trú'
                    ? 'bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-500/20'
                    : 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-border,#dce3e6)] hover:bg-[var(--gis-selected,#e8f1ec)]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${residenceType === 'Thường trú' ? 'bg-white' : 'bg-emerald-500'}`}></span>
                <span>Thường trú</span>
              </button>
              <button
                type="button"
                onClick={() => setResidenceType('Tạm trú')}
                className={`py-2 px-2.5 rounded-xl font-bold border text-xs transition-colors flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer ${
                  residenceType === 'Tạm trú'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs ring-2 ring-amber-500/20'
                    : 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-border,#dce3e6)] hover:bg-[var(--gis-selected,#e8f1ec)]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${residenceType === 'Tạm trú' ? 'bg-white' : 'bg-amber-500'}`}></span>
                <span>Tạm trú</span>
              </button>
              <button
                type="button"
                onClick={() => setResidenceType('Lưu trú')}
                className={`py-2 px-2.5 rounded-xl font-bold border text-xs transition-colors flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer ${
                  residenceType === 'Lưu trú'
                    ? 'bg-purple-600 text-white border-purple-600 shadow-xs ring-2 ring-purple-500/20' // taste-skill-ignore: màu phân loại Lưu trú đồng bộ residenceUtils
                    : 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-border,#dce3e6)] hover:bg-[var(--gis-selected,#e8f1ec)]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${residenceType === 'Lưu trú' ? 'bg-white' : RESIDENCE_TYPE_CONFIG['Lưu trú'].dotBg}`}
                ></span>
                <span>Lưu trú</span>
              </button>
            </div>
          </div>

          {type === 'business' && (
            <div className="p-3 bg-blue-50 dark:bg-blue-950/35 rounded-xl border border-blue-200 dark:border-blue-800 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-7">
                    Tên cơ sở kinh doanh
                  </label>
                  <input
                    id="add-household-field-7"
                    type="text"
                    placeholder="VD: Cà phê Hoàng Kim"
                    value={businessName}
                    onChange={e => setBusinessName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] border border-[var(--gis-control-border,#84939c)] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-8">
                    Ngành nghề
                  </label>
                  <input
                    id="add-household-field-8"
                    type="text"
                    placeholder="Dịch vụ giải khát..."
                    value={businessCategory}
                    onChange={e => setBusinessCategory(e.target.value)}
                    className="w-full px-3 py-1.5 bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] border border-[var(--gis-control-border,#84939c)] rounded-lg text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="p-3 bg-[var(--gis-surface-soft,#f1f5f3)] rounded-xl border border-[var(--gis-border,#dce3e6)]">
            <span className="block font-bold text-[var(--gis-text,#172c35)] mb-2">Số lượng nhân khẩu cư trú:</span>
            <p className="text-xs text-[var(--gis-muted,#526170)]">
              Để trống nếu chưa xác định; nhập 0 khi đã xác nhận không có người cư trú.
            </p>
            {countMismatch && (
              <p role="status" className="text-sm text-amber-700 dark:text-amber-300">
                Các nhóm nhân khẩu chưa khớp tổng. Kiểm tra lại trước khi lưu.
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div>
                <label className="text-xs text-[var(--gis-muted,#526170)] font-bold block" htmlFor="add-household-field-9">
                  Tổng
                </label>
                <input
                  id="add-household-field-9"
                  type="number"
                  min="0"
                  value={residentsCount}
                  onChange={e => setResidentsCount(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full text-center py-1 bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] border border-[var(--gis-control-border,#84939c)] rounded-lg font-bold"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--gis-muted,#526170)] font-bold block" htmlFor="add-household-field-10">
                  Nam
                </label>
                <input
                  id="add-household-field-10"
                  type="number"
                  min="0"
                  value={maleCount}
                  onChange={e => setMaleCount(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full text-center py-1 bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg font-bold text-blue-600 dark:text-blue-300"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--gis-muted,#526170)] font-bold block" htmlFor="add-household-field-11">
                  Nữ
                </label>
                <input
                  id="add-household-field-11"
                  type="number"
                  min="0"
                  value={femaleCount}
                  onChange={e => setFemaleCount(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full text-center py-1 bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg font-bold text-pink-600 dark:text-pink-300"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--gis-muted,#526170)] font-bold block" htmlFor="add-household-field-12">
                  ≥ 18t
                </label>
                <input
                  id="add-household-field-12"
                  type="number"
                  min="0"
                  value={above18Count}
                  onChange={e => setAbove18Count(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full text-center py-1 bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg font-bold text-emerald-600 dark:text-emerald-300"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--gis-muted,#526170)] font-bold block" htmlFor="add-household-field-13">
                  &lt; 18t
                </label>
                <input
                  id="add-household-field-13"
                  type="number"
                  min="0"
                  value={under18Count}
                  onChange={e => setUnder18Count(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full text-center py-1 bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg font-bold text-amber-600 dark:text-amber-300"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[var(--gis-text,#172c35)] mb-1" htmlFor="add-household-field-14">
              Ghi chú cán bộ CSKV:
            </label>
            <textarea
              id="add-household-field-14"
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full p-2.5 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border border-[var(--gis-control-border,#84939c)] rounded-xl focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] text-xs"
            />
          </div>
        </fieldset>
      </form>
    </ResponsiveDialog>
  );
};
