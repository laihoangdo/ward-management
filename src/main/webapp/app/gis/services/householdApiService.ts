import axios from 'axios';
import { fetchAuthorizedPages } from './authorizedPages';
import { HouseholdFacility, HouseholdCreateInput, Resident, DocumentRecord, AuditLogEntry, AuditActionType, SecurityAlert } from '../types';
import { IHousehold } from 'app/shared/model/household.model';
import { IResident } from 'app/shared/model/resident.model';
import { IDocumentRecord } from 'app/shared/model/document-record.model';
import { mapDocumentDto } from './documentLifecycle';

/**
 * Chuyển đổi từ Backend IHousehold (JHipster DTO) sang Frontend HouseholdFacility
 */
export const mapDtoToHousehold = (dto: IHousehold, index: number = 0): HouseholdFacility => {
  const idStr = String(dto.id ?? `hh-${index}`);

  // Tọa độ Bà Điểm mặc định nếu thiếu
  const lat = typeof dto.latitude === 'number' && !isNaN(dto.latitude) && dto.latitude !== 0 ? dto.latitude : 10.854;
  const lng = typeof dto.longitude === 'number' && !isNaN(dto.longitude) && dto.longitude !== 0 ? dto.longitude : 106.612;
  const coordinatesEstimated =
    dto.coordinateMethod === 'RANDOM_WITHIN_TC2' ||
    !(
      typeof dto.latitude === 'number' &&
      Number.isFinite(dto.latitude) &&
      dto.latitude !== 0 &&
      typeof dto.longitude === 'number' &&
      Number.isFinite(dto.longitude) &&
      dto.longitude !== 0
    );

  // Chuyển đổi FacilityType
  let type: 'household' | 'business' | 'special_monitoring' = 'household';
  if (dto.type === 'BUSINESS' || dto.type === 'BOARDING_HOUSE' || dto.type === 'ENTERPRISE') {
    type = 'business';
  } else if (dto.type === 'SPECIAL') {
    type = 'special_monitoring';
  }

  // Chuyển đổi SecurityStatus
  let status: HouseholdFacility['status'] = 'unverified';
  if (dto.status === 'NORMAL') status = type === 'business' ? 'business' : 'normal';
  else if (dto.status === 'WARNING') {
    status = 'warning';
  } else if (dto.status === 'CRITICAL' || dto.status === 'DANGER') {
    status = 'alert';
  } else if (type === 'business') {
    status = 'business';
  }

  const residentsCount = Number(dto.residentsCount ?? 0);
  const maleCount = Number(dto.maleCount ?? 0);
  const femaleCount = Number(dto.femaleCount ?? 0);
  const under18Count = Number(dto.under18Count ?? 0);
  const above18Count = Number(dto.above18Count ?? 0);

  return {
    id: idStr,
    code: dto.code || '',
    houseNumber: dto.houseNumber || '',
    street: dto.street || dto.rawAddress || dto.legacyAddress || '',
    streetName: dto.street?.trim() || undefined,
    rawAddress: dto.rawAddress || dto.legacyAddress || undefined,
    hamlet: dto.hamlet || '',
    legacyHamlet: dto.legacyHamlet?.trim() || undefined,
    hamletId: dto.hamletId || undefined,
    neighborhoodGroup: dto.neighborhoodGroup || '',
    alley: dto.alley || '',
    ownerName: dto.ownerName || '',
    ownerPhone: dto.ownerPhone || '',
    type,
    businessName: dto.businessName || undefined,
    businessCategory: dto.businessCategory || undefined,
    residentsCount,
    maleCount,
    femaleCount,
    under18Count,
    above18Count,
    status,
    warningMessage: dto.warningMessage || undefined,
    licenseExpiry: dto.licenseExpiry || undefined,
    licenseType: dto.licenseType || undefined,
    coordinates: [lat, lng],
    coordinatesEstimated,
    coordinateMethod: dto.coordinateMethod,
    gridPosition: {
      row: Math.floor(index / 10),
      col: index % 10,
    },
    notes: dto.notes || '',
    lastCheckedDate: dto.lastCheckedDate || '',
    officerInCharge: dto.officerInCharge || '',
    residentsList: [],
    inspectionPhotos: [],
  };
};

/**
 * Chuyển đổi từ Frontend HouseholdFacility sang Backend IHousehold (JHipster DTO)
 */
/** street đang là địa chỉ nguồn dùng để hiển thị (hộ chưa có tên đường thật và người dùng chưa chọn đường mới). */
export const showsSourceAddress = (h: Partial<HouseholdFacility>): boolean => !h.streetName && !!h.rawAddress && h.street === h.rawAddress;

export const mapHouseholdToDto = (h: Partial<HouseholdFacility>): IHousehold => {
  const numericId = h.id && !isNaN(Number(h.id)) ? Number(h.id) : undefined;

  // Mapping type sang FacilityType enum
  let type: 'RESIDENTIAL' | 'BUSINESS' | 'BOARDING_HOUSE' | 'RELIGIOUS' | 'SPECIAL' | 'ENTERPRISE' = 'RESIDENTIAL';
  if (h.type === 'business') {
    type = 'BUSINESS';
  } else if (h.type === 'special_monitoring') {
    type = 'SPECIAL';
  }

  // Mapping status sang SecurityStatus enum
  let status: IHousehold['status'];
  if (h.status === 'normal' || h.status === 'business') status = 'NORMAL';
  else if (h.status === 'warning') {
    status = 'WARNING';
  } else if (h.status === 'alert') {
    status = 'CRITICAL';
  }

  const lat = !h.coordinatesEstimated && Array.isArray(h.coordinates) ? h.coordinates[0] : undefined;
  const lng = !h.coordinatesEstimated && Array.isArray(h.coordinates) ? h.coordinates[1] : undefined;

  return {
    id: numericId,
    code: h.code || (numericId ? undefined : `HK-BD-${crypto.randomUUID()}`),
    houseNumber: h.houseNumber || '',
    // Khi chưa có tên đường, street đang hiển thị địa chỉ nguồn: không gửi lại để PATCH giữ nguyên cột street.
    street: showsSourceAddress(h) ? undefined : h.street || '',
    hamlet: h.hamlet || '',
    hamletId: h.hamletId,
    administrativeHamlet: h.hamletId ? { id: h.hamletId } : undefined,
    neighborhoodGroup: h.neighborhoodGroup ?? '',
    alley: h.alley ?? '',
    ownerName: h.ownerName || '',
    ownerPhone: h.ownerPhone ?? '',
    type,
    businessName: h.businessName || null,
    businessCategory: h.businessCategory || null,
    residentsCount: h.residentsCount ?? null,
    maleCount: h.maleCount ?? null,
    femaleCount: h.femaleCount ?? null,
    under18Count: h.under18Count ?? null,
    above18Count: h.above18Count ?? null,
    status,
    warningMessage: h.warningMessage || null,
    licenseExpiry: h.licenseExpiry || null,
    licenseType: h.licenseType || null,
    latitude: lat,
    longitude: lng,
    notes: h.notes ?? '',
    lastCheckedDate: h.lastCheckedDate || undefined,
    officerInCharge: h.officerInCharge ?? '',
  };
};

/**
 * Chuyển đổi từ IResident DTO sang Resident
 */
export const mapResidentDtoToResident = (dto: IResident): Resident => {
  let resType: Resident['residenceType'] = 'Chưa xác minh';
  if (dto.residenceType === 'PERMANENT') resType = 'Thường trú';
  if (dto.residenceType === 'TEMPORARY') resType = 'Tạm trú';
  else if (dto.residenceType === 'STAY') resType = 'Lưu trú';

  return {
    id: String(dto.id),
    fullName: dto.fullName || 'Chưa đặt tên',
    birthYear: dto.birthYear ?? undefined,
    gender: dto.gender === 'FEMALE' ? 'Nữ' : dto.gender === 'MALE' ? 'Nam' : dto.gender === 'OTHER' ? 'Khác' : 'Chưa cập nhật',
    relationship: dto.relationship || '',
    idCardNumber: dto.idCardNumber || undefined,
    residenceType: resType,
    notes: dto.notes || undefined,
    isMonitored: false,
  };
};

/**
 * Chuyển đổi từ Resident sang IResident DTO
 */
export const mapResidentToDto = (r: Resident, householdId?: number | string): IResident => {
  let residenceType: IResident['residenceType'] = 'UNVERIFIED';
  if (r.residenceType === 'Thường trú') residenceType = 'PERMANENT';
  if (r.residenceType === 'Tạm trú') residenceType = 'TEMPORARY';
  else if (r.residenceType === 'Lưu trú') residenceType = 'STAY';

  const numHId = householdId ? Number(householdId) : undefined;

  return {
    id: r.id && !isNaN(Number(r.id)) ? Number(r.id) : undefined,
    fullName: r.fullName,
    idCardNumber: r.idCardNumber || null,
    birthYear: r.birthYear,
    gender: r.gender === 'Nữ' ? 'FEMALE' : r.gender === 'Nam' ? 'MALE' : r.gender === 'Khác' ? 'OTHER' : null,
    relationship: r.relationship,
    residenceType,
    notes: r.notes || null,
    household: numHId ? { id: numHId } : null,
  };
};

/**
 * 1. Tải danh sách tất cả hộ dân từ PostgreSQL
 */

export async function fetchAllHouseholds(_size: number = 1000): Promise<HouseholdFacility[]> {
  const res = await fetchAuthorizedPages<IHousehold>('/api/households');
  if (Array.isArray(res.data)) {
    return res.data.map((dto, idx) => mapDtoToHousehold(dto, idx));
  }
  return [];
}

/**
 * Tải danh sách toàn bộ hộ dân cùng với nhân khẩu thực tế từ PostgreSQL
 */
export async function fetchCompleteHouseholdsFromBackend(): Promise<HouseholdFacility[]> {
  const [householdsRes, residentsRes] = await Promise.all([
    fetchAuthorizedPages<IHousehold>('/api/households'),
    fetchAuthorizedPages<IResident>('/api/residents'),
  ]);

  const rawHouseholds = Array.isArray(householdsRes.data) ? householdsRes.data : [];
  const rawResidents = Array.isArray(residentsRes.data) ? residentsRes.data : [];

  // Gom nhóm nhân khẩu theo household.id
  const residentsByHouseholdId = new Map<number, Resident[]>();
  rawResidents.forEach(rDto => {
    const hId = rDto.household?.id;
    if (hId) {
      if (!residentsByHouseholdId.has(hId)) {
        residentsByHouseholdId.set(hId, []);
      }
      residentsByHouseholdId.get(hId)!.push(mapResidentDtoToResident(rDto));
    }
  });

  return rawHouseholds.map((dto, idx) => {
    const assignedResidents = dto.id ? residentsByHouseholdId.get(dto.id) || [] : [];
    const baseH = mapDtoToHousehold(dto, idx);

    if (assignedResidents.length > 0) return { ...baseH, residentsList: assignedResidents };
    return baseH;
  });
}

/**
 * 2. Thêm mới một hộ dân vào PostgreSQL
 */
export async function createHouseholdInBackend(newH: HouseholdCreateInput): Promise<HouseholdFacility> {
  const dto = mapHouseholdToDto(newH);
  if (!dto.hamletId) {
    const { data } = await axios.get<{ id: number; hamletName: string }[]>('/api/rbac/areas');
    const matches = data.filter(area => area.hamletName === newH.hamlet);
    if (matches.length !== 1) throw new Error('Chọn địa bàn thật, không trùng tên, trước khi thêm hộ dân.');
    dto.hamletId = matches[0].id;
  }
  delete dto.id; // Để database tự sinh ID
  const res = await axios.post<IHousehold>('/api/households', dto);
  const created = mapDtoToHousehold(res.data);
  const createdHouseholdId = res.data.id;

  if (createdHouseholdId) {
    const listToSave: Resident[] = Array.isArray(newH.residentsList) ? newH.residentsList : [];

    const savedResidents: Resident[] = [];
    for (const r of listToSave) {
      try {
        const rDto = mapResidentToDto(r, createdHouseholdId);
        delete rDto.id;
        const rRes = await axios.post<IResident>('/api/residents', rDto);
        savedResidents.push(mapResidentDtoToResident(rRes.data));
      } catch (err) {
        console.warn('Lỗi khi lưu nhân khẩu của hộ mới:', err);
      }
    }

    if (savedResidents.length > 0) {
      created.residentsList = savedResidents;
      created.residentsCount = savedResidents.length;
      created.maleCount = savedResidents.filter(x => x.gender === 'Nam').length;
      created.femaleCount = savedResidents.filter(x => x.gender === 'Nữ').length;
    }
  }

  return created;
}

/**
 * 3. Cập nhật toàn bộ thông tin hộ dân cùng danh sách nhân khẩu trong PostgreSQL
 */
export async function updateHouseholdInBackend(updatedH: HouseholdFacility): Promise<HouseholdFacility> {
  const dto = mapHouseholdToDto(updatedH);
  if (!dto.id) {
    throw new Error('Không thể cập nhật hộ dân không có ID.');
  }

  // 1. Cập nhật thông tin hộ dân
  const res = await axios.patch<IHousehold>(`/api/households/${dto.id}`, dto, {
    headers: { 'Content-Type': 'application/merge-patch+json' },
  });
  const saved = mapDtoToHousehold(res.data);

  // 2. Nếu có danh sách residentsList, đồng bộ chính xác vào bảng resident trong PostgreSQL
  if (Array.isArray(updatedH.residentsList)) {
    try {
      // Lấy danh sách nhân khẩu hiện có trong database của hộ này
      const dbResidentsRes = await axios.get<IResident[]>(`/api/residents?householdId.equals=${dto.id}&size=500`);
      const dbResidents = Array.isArray(dbResidentsRes.data) ? dbResidentsRes.data : [];
      const dbResidentsMap = new Map<number, IResident>();
      dbResidents.forEach(r => {
        if (r.id) dbResidentsMap.set(r.id, r);
      });

      const updatedIds = new Set<number>();
      const finalResidentsList: Resident[] = [];

      for (const r of updatedH.residentsList) {
        const numId = Number(r.id);
        const isExistingInDb = !isNaN(numId) && dbResidentsMap.has(numId);

        if (isExistingInDb) {
          // Cập nhật nhân khẩu đã tồn tại
          updatedIds.add(numId);
          try {
            const rDto = mapResidentToDto(r, dto.id);
            const rRes = await axios.put<IResident>(`/api/residents/${numId}`, rDto);
            finalResidentsList.push(mapResidentDtoToResident(rRes.data));
          } catch (e) {
            console.warn(`Lỗi khi cập nhật nhân khẩu ${numId}:`, e);
            throw e;
          }
        } else {
          // Thêm mới nhân khẩu chưa có trong DB
          try {
            const rDto = mapResidentToDto(r, dto.id);
            delete rDto.id;
            const rRes = await axios.post<IResident>('/api/residents', rDto);
            finalResidentsList.push(mapResidentDtoToResident(rRes.data));
          } catch (e) {
            console.warn(`Lỗi khi thêm mới nhân khẩu ${r.fullName}:`, e);
            throw e;
          }
        }
      }

      // Xóa các nhân khẩu trong DB không còn trong updatedH.residentsList
      for (const [dbId] of dbResidentsMap) {
        if (!updatedIds.has(dbId)) {
          try {
            await axios.delete(`/api/residents/${dbId}`);
          } catch (e) {
            console.warn(`Lỗi khi xóa nhân khẩu cũ ${dbId}:`, e);
          }
        }
      }

      saved.residentsList = finalResidentsList;
      saved.residentsCount = finalResidentsList.length;
      saved.maleCount = finalResidentsList.filter(x => x.gender === 'Nam').length;
      saved.femaleCount = finalResidentsList.filter(x => x.gender === 'Nữ').length;
    } catch (syncErr) {
      console.warn('Lỗi khi đồng bộ nhân khẩu với PostgreSQL:', syncErr);
      throw syncErr;
    }
  } else {
    saved.residentsList = updatedH.residentsList;
  }

  return saved;
}

/**
 * 4. Cập nhật nhanh ghi chú kiểm tra trong PostgreSQL
 */
export async function updateHouseholdNotesInBackend(id: string | number, notes: string): Promise<void> {
  const numericId = Number(id);
  if (isNaN(numericId)) return;
  await axios.patch(
    `/api/households/${numericId}`,
    { id: numericId, notes },
    { headers: { 'Content-Type': 'application/merge-patch+json' } },
  );
}

/**
 * 5. Cập nhật tọa độ GPS kéo thả trong PostgreSQL
 */
export async function updateHouseholdCoordinatesInBackend(
  updates: { id: string | number; coordinates: [number, number] }[],
): Promise<void> {
  for (const u of updates) {
    const numericId = Number(u.id);
    if (!isNaN(numericId)) {
      await axios.patch(
        `/api/households/${numericId}`,
        {
          id: numericId,
          latitude: u.coordinates[0],
          longitude: u.coordinates[1],
        },
        { headers: { 'Content-Type': 'application/merge-patch+json' } },
      );
    }
  }
}

/**
 * 6. Xóa một hộ dân khỏi PostgreSQL
 */
export async function deleteHouseholdInBackend(id: string | number): Promise<void> {
  const numericId = Number(id);
  if (isNaN(numericId)) return;

  // Xóa tuần tự các nhân khẩu trực thuộc hộ trước để tránh lỗi khóa ngoại (foreign key constraint)
  try {
    const res = await axios.get<IResident[]>(`/api/residents?householdId.equals=${numericId}&size=500`);
    if (Array.isArray(res.data) && res.data.length > 0) {
      for (const r of res.data) {
        if (r.id) {
          await axios.delete(`/api/residents/${r.id}`);
        }
      }
    }
  } catch (e) {
    console.warn('Lỗi khi dọn nhân khẩu của hộ:', e);
  }

  await axios.delete(`/api/households/${numericId}`);
}

/**
 * 7. Thêm nhân khẩu vào cơ sở dữ liệu PostgreSQL
 */
export async function createResidentInBackend(resident: Resident, householdId: string | number): Promise<Resident> {
  const dto = mapResidentToDto(resident, householdId);
  delete dto.id;
  const res = await axios.post<IResident>('/api/residents', dto);
  return mapResidentDtoToResident(res.data);
}

/**
 * 8. Cập nhật nhân khẩu trong cơ sở dữ liệu PostgreSQL
 */
export async function updateResidentInBackend(resident: Resident, householdId: string | number): Promise<Resident> {
  const dto = mapResidentToDto(resident, householdId);
  if (!dto.id) {
    return createResidentInBackend(resident, householdId);
  }
  const res = await axios.put<IResident>(`/api/residents/${dto.id}`, dto);
  return mapResidentDtoToResident(res.data);
}

/**
 * 9. Xóa nhân khẩu khỏi cơ sở dữ liệu PostgreSQL
 */
export async function deleteResidentInBackend(residentId: string | number): Promise<void> {
  const numId = Number(residentId);
  if (isNaN(numId)) return;
  await axios.delete(`/api/residents/${numId}`);
}

/**
 * 10. Tải danh sách tất cả nhân khẩu từ PostgreSQL
 */
export async function fetchAllResidents(_size: number = 3000): Promise<IResident[]> {
  const res = await fetchAuthorizedPages<IResident>('/api/residents');
  return Array.isArray(res.data) ? res.data : [];
}

/**
 * 11. Tải danh sách hồ sơ giấy tờ từ PostgreSQL
 */
export async function fetchAllDocumentRecords(_size: number = 1000): Promise<DocumentRecord[]> {
  const res = await fetchAuthorizedPages<IDocumentRecord>('/api/document-records');
  if (Array.isArray(res.data)) {
    return res.data.map(dto => mapDocumentDto(dto));
  }
  return [];
}

function inferActionType(action: string): AuditActionType {
  const a = (action || '').toLowerCase();
  if (a.includes('tọa độ') || a.includes('gps') || a.includes('coordinate')) return 'coordinate_update';
  if (a.includes('đăng ký') || a.includes('thêm') || a.includes('hộ dân')) return 'household_add';
  if (a.includes('gia hạn') || a.includes('renew')) return 'document_renew';
  if (a.includes('nhắc nhở') || a.includes('đôn đốc') || a.includes('reminder')) return 'reminder_sent';
  if (a.includes('ocr') || a.includes('cccd') || a.includes('scan')) return 'ocr_scan';
  if (a.includes('cán bộ') || a.includes('tài khoản')) return 'officer_update';
  return 'profile_update';
}

/**
 * 12. Tải danh sách nhật ký tuần tra / kiểm tra thực địa từ PostgreSQL
 */
export async function fetchPatrolLogsFromBackend(size: number = 200, signal?: AbortSignal): Promise<AuditLogEntry[]> {
  const url = `/api/patrol-logs?page=0&size=${size}&sort=id,desc&cacheBuster=${Date.now()}`;
  const res = await (signal ? axios.get<any[]>(url, { signal }) : axios.get<any[]>(url));
  if (!Array.isArray(res.data)) throw new Error('Dữ liệu nhật ký từ máy chủ không hợp lệ.');
  if (Array.isArray(res.data) && res.data.length > 0) {
    return res.data.map(dto => {
      const d = new Date(dto.timestamp ?? NaN);
      const pad = (n: number) => String(n).padStart(2, '0');
      const formattedDate = Number.isFinite(d.getTime())
        ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
        : '';

      let detailsText = dto.details || '';
      let actionType: AuditActionType = inferActionType(dto.action);
      let targetType: 'household' | 'document' | 'officer' | 'system' = 'household';
      let targetCode: string | undefined = undefined;
      let previousValue: string | undefined = undefined;
      let newValue: string | undefined = undefined;
      let deviceInfo: string | undefined;
      let integrityHash: string | undefined;
      let status: 'success' | 'warning' | 'info' = 'success';

      // Nếu details được lưu dưới dạng JSON metadata
      if (dto.details && typeof dto.details === 'string' && dto.details.trim().startsWith('{')) {
        try {
          const meta = JSON.parse(dto.details);
          if (meta.text !== undefined) detailsText = meta.text;
          if (meta.actionType) actionType = meta.actionType;
          if (meta.targetType) targetType = meta.targetType;
          if (meta.targetCode) targetCode = meta.targetCode;
          if (meta.previousValue) previousValue = meta.previousValue;
          if (meta.newValue) newValue = meta.newValue;
          if (meta.deviceInfo) deviceInfo = meta.deviceInfo;
          if (typeof meta.integrityHash === 'string' && /^SHA256:\s*[a-f\d]{64}$/i.test(meta.integrityHash))
            integrityHash = meta.integrityHash;
          if (meta.status) status = meta.status;
        } catch {
          // Giữ nguyên detailsText nếu không parse được JSON
        }
      }

      // Tách targetCode nếu có dạng "[CODE] Title"
      let targetTitle = dto.target || '';
      if (targetTitle.startsWith('[') && targetTitle.includes('] ')) {
        const closeIdx = targetTitle.indexOf('] ');
        if (!targetCode) {
          targetCode = targetTitle.slice(1, closeIdx);
        }
        targetTitle = targetTitle.slice(closeIdx + 2);
      }

      return {
        id: `LOG-DB-${dto.id}`,
        timestamp: formattedDate,
        createdAt: Number.isFinite(d.getTime()) ? d.getTime() : 0,
        actionType,
        actionLabel: dto.action || 'Nhật ký công tác',
        officerName: dto.officerName || '',
        officerBadge: dto.badgeNumber || '',
        targetType,
        targetCode,
        targetTitle,
        details: detailsText,
        previousValue,
        newValue,
        ipAddress: dto.ipAddress || 'Không ghi nhận',
        deviceInfo,
        integrityHash,
        status,
      };
    });
  }
  return [];
}

/**
 * 12b. Lưu nhật ký thao tác / tuần tra thực địa vào PostgreSQL
 */
export async function savePatrolLogInBackend(log: Partial<AuditLogEntry>): Promise<AuditLogEntry | null> {
  try {
    const rawDetails = log.details || '';
    const metadata = {
      text: rawDetails,
      actionType: log.actionType || 'profile_update',
      targetType: log.targetType || 'household',
      targetCode: log.targetCode,
      previousValue: log.previousValue,
      newValue: log.newValue,
      deviceInfo: log.deviceInfo,
      status: log.status || 'success',
    };

    let targetStr = log.targetTitle || '';
    if (log.targetCode && !targetStr.includes(log.targetCode)) {
      targetStr = `[${log.targetCode}] ${targetStr}`;
    }

    const payload = {
      action: log.actionLabel || 'Nhật ký công tác',
      target: targetStr,
      details: JSON.stringify(metadata),
      officerName: log.officerName || '',
      badgeNumber: log.officerBadge || '',
      timestamp: new Date(log.createdAt || Date.now()).toISOString(),
    };

    const res = await axios.post<any>('/api/patrol-logs', payload);
    if (res.data && res.data.id) {
      const dto = res.data;
      const d = dto.timestamp ? new Date(dto.timestamp) : new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const formattedDate = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

      return {
        id: `LOG-DB-${dto.id}`,
        timestamp: formattedDate,
        createdAt: d.getTime(),
        actionType: log.actionType || 'profile_update',
        actionLabel: dto.action || 'Nhật ký công tác',
        officerName: dto.officerName || '',
        officerBadge: dto.badgeNumber || '',
        targetType: log.targetType || 'household',
        targetCode: log.targetCode,
        targetTitle: log.targetTitle || dto.target || 'Địa bàn Xã Bà Điểm',
        details: rawDetails,
        previousValue: log.previousValue,
        newValue: log.newValue,
        ipAddress: dto.ipAddress || undefined,
        deviceInfo: log.deviceInfo,
        status: log.status || 'success',
      };
    }
  } catch (err) {
    console.error('Lỗi khi lưu nhật ký thao tác vào PostgreSQL:', err);
  }
  return null;
}

/**
 * 13. Tải danh sách cảnh báo an ninh từ PostgreSQL
 */
export async function fetchSecurityAlertsFromBackend(size: number = 100): Promise<SecurityAlert[]> {
  const res = await axios.get<any[]>(`/api/security-alerts?page=0&size=${size}&sort=id,desc&cacheBuster=${Date.now()}`);
  if (!Array.isArray(res.data)) throw new Error('Dữ liệu cảnh báo từ máy chủ không hợp lệ.');
  if (Array.isArray(res.data) && res.data.length > 0) {
    return res.data.map(dto => {
      const sevMap: Record<string, any> = {
        CRITICAL: 'critical',
        HIGH: 'high',
        MEDIUM: 'medium',
        LOW: 'low',
        INFO: 'info',
      };

      return {
        id: `ALERT-DB-${dto.id}`,
        timestamp: dto.reportedAt ? new Date(dto.reportedAt).toLocaleDateString('vi-VN') : '',
        severity: sevMap[dto.severity] || 'medium',
        title: dto.title || 'Cảnh báo an ninh trật tự',
        details: dto.description || '',
        sourceIp: '',
        targetResource: '/api/security-alerts',
        emailNotified: false,
        adminEmailTarget: '',
        resolved: !!dto.isResolved,
        resolvedAt: dto.resolvedAt ? new Date(dto.resolvedAt).toLocaleDateString('vi-VN') : undefined,
      };
    });
  }
  return [];
}
