import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { EntryDialog } from '../subjects/SubjectDetail';
import { displayDay, genderLabel, todayIso } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import { fetchFacility, licenseLabel } from '../facilities/facilityModel';
import { FacilityRecordSections, LicenseBadges, type FacilityDialog } from '../facilities/FacilityDetail';
import TenantDialog from './TenantDialog';
import { BOARDING_API, occupancyText, type Row } from './boardingModel';

type Dialog =
  '' | { addRoom: true } | { editRoom: Row } | { checkIn: Row } | { editTenancy: Row; room: Row } | { moveOut: Row } | { moveRoom: Row };

/** Warning badges of a current stay, shared with the room cards. */
export function TenancyBadges({ tenancy }: { tenancy: Row }) {
  return (
    <>
      {tenancy.undeclared && <span className="roster-badge roster-badge--warn">Chưa khai báo</span>}
      {tenancy.expired && <span className="roster-badge subject-badge--danger">Quá hạn ở {displayDay(tenancy.ends_on)}</span>}
      {tenancy.expiring && <span className="roster-badge roster-badge--warn">Hết hạn ở {displayDay(tenancy.ends_on)}</span>}
    </>
  );
}

const roomTitle = (room: Row) =>
  [
    `Phòng ${room.code}`,
    room.floor !== null && room.floor !== undefined && (room.floor === 0 ? 'Tầng trệt' : `Tầng ${room.floor}`),
    room.area_m2 && `${String(room.area_m2).replace('.', ',')} m²`,
  ]
    .filter(Boolean)
    .join(' · ');

/**
 * One boarding house: rooms and tenants, then the establishment facts of the same household (owner, employees, violations,
 * papers, photos) loaded from /api/facilities so they are read and edited here as well.
 */
export default function BoardingHouseDetail({
  house,
  canManage,
  onChanged,
  onOpenFacility,
  onClose,
  inDrawer = false,
}: {
  house: Row;
  canManage: boolean;
  onChanged: (house: Row) => void;
  onOpenFacility: (id: string) => void;
  onClose?: () => void;
  inDrawer?: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog>('');
  const rooms: Row[] = house.rooms ?? [];
  const history: Row[] = house.history ?? [];
  const open = rooms.filter(r => r.status === 'ACTIVE');
  const closed = rooms.filter(r => r.status !== 'ACTIVE');
  const close = () => setDialog('');
  const [facility, setFacility] = useState<Row | null>(null);
  const [facilityError, setFacilityError] = useState('');
  const [facilityDialog, setFacilityDialog] = useState<FacilityDialog>('');
  const canManageFacility = Boolean(house.canManageFacilities);

  useEffect(() => {
    let live = true;
    setFacilityError('');
    fetchFacility(house.id)
      .then(data => live && setFacility(data))
      .catch(e => live && setFacilityError(errorText(e)));
    return () => {
      live = false;
    };
  }, [house.id]);

  const send = async (method: 'post' | 'put', path: string, body: Record<string, unknown>) => {
    const { data } = await axios[method]<Row>(`${BOARDING_API}/${house.id}/${path}`, body);
    onChanged(data);
  };

  const tenantCard = (t: Row, room: Row) => (
    <li key={t.id} className="roster-member-card">
      <div className="roster-member-info">
        <div className="roster-member-title-row">
          <strong>{t.full_name}</strong>
          {t.resident_id && <span className="roster-badge roster-badge--ok">Nhân khẩu địa bàn</span>}
          <TenancyBadges tenancy={t} />
        </div>
        <span className="roster-member-meta">
          {[
            t.birth_year && `Sinh ${t.birth_year}`,
            t.gender && genderLabel(t.gender),
            t.identity_masked && `ĐDCN ${t.identity_masked}`,
            t.phone,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {(t.home_address || t.workplace) && (
          <span className="roster-member-meta">
            {[t.home_address && `Thường trú: ${t.home_address}`, t.workplace && `Làm việc: ${t.workplace}`].filter(Boolean).join(' · ')}
          </span>
        )}
        <span className="roster-member-meta">
          {[
            `Đến ${displayDay(t.moved_in_on)}`,
            t.declared_on ? `khai báo ${displayDay(t.declared_on)}` : 'chưa khai báo',
            t.expected_until && `ở đến ${displayDay(t.expected_until)}`,
            t.temporary_until && `tạm trú đến ${displayDay(t.temporary_until)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {t.notes && <span className="roster-member-meta">{t.notes}</span>}
      </div>
      {canManage && (
        <div className="roster-actions">
          <button type="button" className="roster-btn-sm" onClick={() => setDialog({ editTenancy: t, room })}>
            Sửa
          </button>
          {open.length > 1 && (
            <button type="button" className="roster-btn-sm" onClick={() => setDialog({ moveRoom: t })}>
              Chuyển phòng
            </button>
          )}
          <button type="button" className="roster-btn-sm" onClick={() => setDialog({ moveOut: t })}>
            Chuyển đi
          </button>
        </div>
      )}
    </li>
  );

  const roomCard = (room: Row) => {
    const tenants: Row[] = room.tenants ?? [];
    return (
      <li key={room.id} className="roster-subcard boarding-room" data-over-capacity={room.over_capacity || undefined}>
        <div className="boarding-room-head">
          <div>
            <strong>{roomTitle(room)}</strong>
            <div className="roster-actions subject-badges">
              {room.status === 'ACTIVE' ? (
                <span className={`roster-badge ${room.over_capacity ? 'subject-badge--danger' : 'roster-badge--muted'}`}>
                  {occupancyText(room.occupied ?? tenants.length, room.capacity)}
                  {room.over_capacity ? ' · vượt số người tối đa' : ''}
                </span>
              ) : (
                <span className="roster-badge roster-badge--muted">Ngừng sử dụng</span>
              )}
            </div>
            {room.notes && <span className="roster-member-meta">{room.notes}</span>}
          </div>
          {canManage && (
            <div className="roster-actions">
              {room.status === 'ACTIVE' && (
                <button type="button" className="roster-primary roster-btn-sm" onClick={() => setDialog({ checkIn: room })}>
                  + Người thuê
                </button>
              )}
              <button type="button" className="roster-btn-sm" onClick={() => setDialog({ editRoom: room })}>
                Sửa phòng
              </button>
            </div>
          )}
        </div>
        {room.status === 'ACTIVE' && tenants.length === 0 && <p className="roster-subline">Phòng trống.</p>}
        {tenants.length > 0 && <ul className="subject-entries">{tenants.map(t => tenantCard(t, room))}</ul>}
      </li>
    );
  };

  const roomFields = (editing: boolean) => [
    { key: 'code', label: 'Số / tên phòng', required: true, max: 50 },
    { key: 'capacity', label: 'Số người tối đa', required: true, max: 2 },
    { key: 'floor', label: 'Tầng (0 = tầng trệt)', max: 2 },
    { key: 'area', label: 'Diện tích (m²)', max: 8 },
    ...(editing
      ? [
          {
            key: 'status',
            label: 'Trạng thái',
            type: 'select' as const,
            options: [
              ['ACTIVE', 'Đang sử dụng'],
              ['CLOSED', 'Ngừng sử dụng'],
            ],
          },
        ]
      : []),
    { key: 'notes', label: 'Ghi chú', type: 'textarea' as const },
  ];
  const roomInitial = (room: Row) => ({
    code: room.code ?? '',
    capacity: String(room.capacity ?? ''),
    floor: room.floor === null || room.floor === undefined ? '' : String(room.floor),
    area: room.area_m2 ? String(room.area_m2).replace('.', ',') : '',
    status: room.status ?? 'ACTIVE',
    notes: room.notes ?? '',
  });

  return (
    <section className="roster-detail" aria-label={`Nhà trọ ${house.business_name || house.raw_address}`}>
      <div className="roster-detail-header">
        {!inDrawer && (
          <div>
            <h2>{house.business_name || 'Nhà trọ chưa có tên'}</h2>
            <p className="roster-subline">{house.raw_address}</p>
            <div className="roster-actions subject-badges">
              <span className="roster-badge roster-badge--muted">
                {house.room_count} phòng · {house.tenant_count}/{house.capacity_total} người
              </span>
              {house.undeclared_count > 0 && (
                <span className="roster-badge roster-badge--warn">{house.undeclared_count} người chưa khai báo</span>
              )}
              {house.over_capacity_rooms > 0 && (
                <span className="roster-badge subject-badge--danger">{house.over_capacity_rooms} phòng vượt số người</span>
              )}
              <LicenseBadges facility={house} />
            </div>
          </div>
        )}
        <div className="roster-actions">
          {canManage && (
            <button className="roster-primary" onClick={() => setDialog({ addRoom: true })}>
              + Phòng
            </button>
          )}
          <button onClick={() => onOpenFacility(house.id)}>Mở ở Cơ sở kinh doanh</button>
          {onClose && <button onClick={onClose}>Đóng</button>}
        </div>
      </div>

      <dl className="roster-profile">
        <div>
          <dt>Giấy phép</dt>
          <dd>
            {house.license_type ? licenseLabel(house.license_type) : 'Chưa có'}
            {house.license_number ? ` · số ${house.license_number}` : ''}
          </dd>
        </div>
        <div>
          <dt>Thời hạn giấy phép</dt>
          <dd>{house.license_expiry_on ? displayDay(house.license_expiry_on) : 'Chưa ghi'}</dd>
        </div>
      </dl>

      <h3 className="boarding-section-title">Phòng đang sử dụng ({open.length})</h3>
      {open.length === 0 && (
        <p className="roster-subline">
          Chưa khai phòng.{canManage ? ' Bấm “+ Phòng” để thêm phòng và số người tối đa, rồi đăng ký người thuê vào từng phòng.' : ''}
        </p>
      )}
      <ul className="boarding-rooms">{open.map(roomCard)}</ul>

      {closed.length > 0 && (
        <details className="roster-subcard">
          <summary>Phòng ngừng sử dụng ({closed.length})</summary>
          <ul className="boarding-rooms">{closed.map(roomCard)}</ul>
        </details>
      )}

      <details className="roster-subcard">
        <summary>Người đã chuyển đi ({history.length})</summary>
        {history.length === 0 && <p className="roster-subline">Chưa có.</p>}
        <ul className="subject-entries">
          {history.map(t => (
            <li key={t.id} className="roster-member-card">
              <div className="roster-member-info">
                <strong>{t.full_name}</strong>
                <span className="roster-member-meta">
                  {[
                    t.room_code && `Phòng ${t.room_code}`,
                    `${displayDay(t.moved_in_on)} – ${displayDay(t.moved_out_on)}`,
                    t.identity_masked && `ĐDCN ${t.identity_masked}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </details>

      <div className="boarding-section-head">
        <h3 className="boarding-section-title">Chủ trọ, nhân viên, vi phạm, giấy tờ</h3>
        {canManageFacility && facility && (
          <div className="roster-actions">
            <button type="button" className="roster-btn-sm" onClick={() => setFacilityDialog('employee')}>
              + Nhân viên
            </button>
            <button type="button" className="roster-btn-sm" onClick={() => setFacilityDialog('violation')}>
              + Vi phạm
            </button>
          </div>
        )}
      </div>
      {facilityError && (
        <p role="alert" className="roster-error">
          {facilityError}
        </p>
      )}
      {!facility && !facilityError && (
        <p role="status" className="roster-subline">
          Đang tải chủ trọ, nhân viên, vi phạm…
        </p>
      )}
      {facility && (
        <FacilityRecordSections
          facility={facility}
          canManage={canManageFacility}
          onChanged={setFacility}
          dialog={facilityDialog}
          setDialog={setFacilityDialog}
        />
      )}

      {typeof dialog === 'object' && 'addRoom' in dialog && (
        <EntryDialog
          title="Thêm phòng"
          initial={{ capacity: '2' }}
          fields={roomFields(false)}
          submit={data => send('post', 'rooms', data)}
          onClose={close}
        />
      )}
      {typeof dialog === 'object' && 'editRoom' in dialog && (
        <EntryDialog
          title={`Sửa phòng ${dialog.editRoom.code}`}
          initial={roomInitial(dialog.editRoom)}
          fields={roomFields(true)}
          submit={data => send('put', `rooms/${dialog.editRoom.id}`, data)}
          onClose={close}
        />
      )}
      {typeof dialog === 'object' && 'checkIn' in dialog && (
        <TenantDialog houseId={house.id} room={dialog.checkIn} onSaved={onChanged} onClose={close} />
      )}
      {typeof dialog === 'object' && 'editTenancy' in dialog && (
        <TenantDialog houseId={house.id} room={dialog.room} tenancy={dialog.editTenancy} onSaved={onChanged} onClose={close} />
      )}
      {typeof dialog === 'object' && 'moveOut' in dialog && (
        <EntryDialog
          title={`Chuyển đi: ${dialog.moveOut.full_name}`}
          initial={{ date: todayIso() }}
          fields={[
            { key: 'date', label: 'Ngày chuyển đi', type: 'date', required: true },
            { key: 'notes', label: 'Ghi chú (nơi chuyển đến…)', type: 'textarea' },
          ]}
          submit={data => send('post', `tenants/${dialog.moveOut.id}/move-out`, data)}
          onClose={close}
        />
      )}
      {typeof dialog === 'object' && 'moveRoom' in dialog && (
        <EntryDialog
          title={`Chuyển phòng: ${dialog.moveRoom.full_name}`}
          initial={{ roomId: open.find(r => r.id !== dialog.moveRoom.room_id)?.id ?? '', date: todayIso() }}
          fields={[
            {
              key: 'roomId',
              label: 'Chuyển sang phòng',
              type: 'select',
              required: true,
              options: open
                .filter(r => r.id !== dialog.moveRoom.room_id)
                .map(r => [r.id, `${r.code} (${occupancyText(r.occupied ?? 0, r.capacity)})`]),
            },
            { key: 'date', label: 'Ngày chuyển phòng', type: 'date', required: true },
          ]}
          submit={data => send('post', `tenants/${dialog.moveRoom.id}/move-room`, data)}
          onClose={close}
        />
      )}
    </section>
  );
}
