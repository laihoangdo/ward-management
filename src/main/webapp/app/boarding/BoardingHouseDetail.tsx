import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { EntryDialog, Fact, FactList, RecordItem, RecordList, RecordSection } from '../shared/patterns';
import { Alert, Badge, Button } from '../shared/ui/primitives';
import { cn } from '../shared/lib/cn';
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
      {tenancy.undeclared && <Badge tone="warning">Chưa khai báo</Badge>}
      {tenancy.expired && <Badge tone="danger">Quá hạn ở {displayDay(tenancy.ends_on)}</Badge>}
      {tenancy.expiring && <Badge tone="warning">Hết hạn ở {displayDay(tenancy.ends_on)}</Badge>}
    </>
  );
}

/** Occupancy and warning badges of a boarding house (detail header and list drawer). */
export function BoardingHouseBadges({ house }: { house: Row }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Badge>
        {house.room_count} phòng · {house.tenant_count}/{house.capacity_total} người
      </Badge>
      {house.undeclared_count > 0 && <Badge tone="warning">{house.undeclared_count} người chưa khai báo</Badge>}
      {house.over_capacity_rooms > 0 && <Badge tone="danger">{house.over_capacity_rooms} phòng vượt số người</Badge>}
      <LicenseBadges facility={house} />
    </div>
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
    <RecordItem
      key={t.id}
      title={t.full_name}
      badges={
        <>
          {t.resident_id && <Badge tone="ok">Nhân khẩu địa bàn</Badge>}
          <TenancyBadges tenancy={t} />
        </>
      }
      meta={[
        t.birth_year && `Sinh ${t.birth_year}`,
        t.gender && genderLabel(t.gender),
        t.identity_masked && `ĐDCN ${t.identity_masked}`,
        t.phone,
      ]}
      action={
        canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialog({ editTenancy: t, room })}>
              Sửa
            </Button>
            {open.length > 1 && (
              <Button variant="outline" size="sm" onClick={() => setDialog({ moveRoom: t })}>
                Chuyển phòng
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setDialog({ moveOut: t })}>
              Chuyển đi
            </Button>
          </div>
        ) : undefined
      }
    >
      {(t.home_address || t.workplace) && (
        <span className="text-xs text-muted-foreground">
          {[t.home_address && `Thường trú: ${t.home_address}`, t.workplace && `Làm việc: ${t.workplace}`].filter(Boolean).join(' · ')}
        </span>
      )}
      <span className="text-xs text-muted-foreground">
        {[
          `Đến ${displayDay(t.moved_in_on)}`,
          t.declared_on ? `khai báo ${displayDay(t.declared_on)}` : 'chưa khai báo',
          t.expected_until && `ở đến ${displayDay(t.expected_until)}`,
          t.temporary_until && `tạm trú đến ${displayDay(t.temporary_until)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {t.notes && <span className="text-xs text-muted-foreground">{t.notes}</span>}
    </RecordItem>
  );

  const roomCard = (room: Row) => {
    const tenants: Row[] = room.tenants ?? [];
    return (
      <li
        key={room.id}
        data-over-capacity={room.over_capacity || undefined}
        className={cn(
          'flex flex-col gap-2 rounded-lg border border-border bg-card px-3 py-2.5',
          room.over_capacity && 'border-status-danger-line shadow-[inset_3px_0_0_var(--status-danger)]',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <strong className="font-semibold">{roomTitle(room)}</strong>
            <div className="flex flex-wrap gap-1">
              {room.status === 'ACTIVE' ? (
                <Badge tone={room.over_capacity ? 'danger' : 'neutral'}>
                  {occupancyText(room.occupied ?? tenants.length, room.capacity)}
                  {room.over_capacity ? ' · vượt số người tối đa' : ''}
                </Badge>
              ) : (
                <Badge>Ngừng sử dụng</Badge>
              )}
            </div>
            {room.notes && <span className="text-xs text-muted-foreground">{room.notes}</span>}
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              {room.status === 'ACTIVE' && (
                <Button size="sm" onClick={() => setDialog({ checkIn: room })}>
                  + Người thuê
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setDialog({ editRoom: room })}>
                Sửa phòng
              </Button>
            </div>
          )}
        </div>
        {room.status === 'ACTIVE' && tenants.length === 0 && <p className="m-0 text-sm text-muted-foreground">Phòng trống.</p>}
        {tenants.length > 0 && <RecordList>{tenants.map(t => tenantCard(t, room))}</RecordList>}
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
    <section className="flex flex-col gap-4 text-sm" aria-label={`Nhà trọ ${house.business_name || house.raw_address}`}>
      <div className="flex flex-col gap-3 border-b border-border pb-4">
        {!inDrawer && (
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold">{house.business_name || 'Nhà trọ chưa có tên'}</h2>
            <p className="m-0 text-muted-foreground">{house.raw_address}</p>
            <BoardingHouseBadges house={house} />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {canManage && <Button onClick={() => setDialog({ addRoom: true })}>+ Phòng</Button>}
          <Button variant="outline" onClick={() => onOpenFacility(house.id)}>
            Mở ở Cơ sở kinh doanh
          </Button>
          {onClose && (
            <Button variant="ghost" onClick={onClose}>
              Đóng
            </Button>
          )}
        </div>
      </div>

      <FactList>
        <Fact label="Giấy phép">
          {house.license_type ? licenseLabel(house.license_type) : 'Chưa có'}
          {house.license_number ? ` · số ${house.license_number}` : ''}
        </Fact>
        <Fact label="Thời hạn giấy phép">{house.license_expiry_on ? displayDay(house.license_expiry_on) : 'Chưa ghi'}</Fact>
      </FactList>

      <h3 className="m-0 text-base font-semibold">Phòng đang sử dụng ({open.length})</h3>
      {open.length === 0 && (
        <p className="m-0 text-muted-foreground">
          Chưa khai phòng.{canManage ? ' Bấm “+ Phòng” để thêm phòng và số người tối đa, rồi đăng ký người thuê vào từng phòng.' : ''}
        </p>
      )}
      <ul className="m-0 grid list-none gap-2 p-0">{open.map(roomCard)}</ul>

      {closed.length > 0 && (
        <RecordSection title="Phòng ngừng sử dụng" count={closed.length} defaultOpen={false}>
          <ul className="m-0 grid list-none gap-2 p-0">{closed.map(roomCard)}</ul>
        </RecordSection>
      )}

      <RecordSection title="Người đã chuyển đi" count={history.length} empty="Chưa có." defaultOpen={false}>
        {history.length > 0 && (
          <RecordList>
            {history.map(t => (
              <RecordItem
                key={t.id}
                title={t.full_name}
                meta={[
                  t.room_code && `Phòng ${t.room_code}`,
                  `${displayDay(t.moved_in_on)} – ${displayDay(t.moved_out_on)}`,
                  t.identity_masked && `ĐDCN ${t.identity_masked}`,
                ]}
              />
            ))}
          </RecordList>
        )}
      </RecordSection>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-base font-semibold">Chủ trọ, nhân viên, vi phạm, giấy tờ</h3>
        {canManageFacility && facility && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setFacilityDialog('employee')}>
              + Nhân viên
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFacilityDialog('violation')}>
              + Vi phạm
            </Button>
          </div>
        )}
      </div>
      {facilityError && <Alert tone="danger">{facilityError}</Alert>}
      {!facility && !facilityError && (
        <p role="status" className="m-0 text-muted-foreground">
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
