package com.policemanagement.com.service.boarding;

import com.policemanagement.com.service.CccdProtection;
import com.policemanagement.com.service.SearchText;
import com.policemanagement.com.service.facility.FacilityService;
import com.policemanagement.com.service.rbac.RbacService;
import com.policemanagement.com.service.roster.RosterCrypto;
import com.policemanagement.com.service.roster.RosterService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Boarding houses (nhà trọ / cơ sở lưu trú) of the current hamlet: roster households of type BOARDING_HOUSE, their rooms and
 * the tenancy log of who stays in which room. Name, owner and licence stay on the roster household and the establishment
 * screen. Viewing follows the roster scope; writing needs canManageBoardingHouses. Nothing is deleted: rooms are closed and
 * tenancies end with a move-out date, so the history stays.
 */
@Service
@Transactional
public class BoardingHouseService {

    public static final String TYPE = "BOARDING_HOUSE";
    public static final String PERMISSION = "canManageBoardingHouses";
    /** Days before a stay ends (expected end or the linked resident's temporary-residence record) that it is flagged. */
    public static final int EXPIRY_WARNING_DAYS = 30;
    public static final List<String> DUE = List.of("UNDECLARED", "EXPIRING", "OVER_CAPACITY", "NO_ROOMS", "LICENSE");
    static final int PAGE_SIZE = 30;
    public static final int EXPORT_LIMIT = 5000;
    private static final String TYPE_SQL = "h.type='BOARDING_HOUSE'";
    private static final String SOON = "current_date + " + EXPIRY_WARNING_DAYS;
    /** End of the linked resident's latest temporary-residence record (tạm trú), when the tenant is on the roster. */
    private static final String TEMPORARY_UNTIL =
        "(select max(rr.valid_to) from tc2_roster.residence_record rr where rr.resident_id=t.resident_id and rr.record_kind='TEMPORARY')";
    private static final String CURRENT = "t.household_id=h.id and t.moved_out_on is null";
    private static final String EXPIRING = "(t.expected_until <= " + SOON + " or " + TEMPORARY_UNTIL + " <= " + SOON + ")";
    private static final String OVER_CAPACITY =
        "exists (select 1 from boarding_room r where r.household_id=h.id and r.status='ACTIVE' and r.capacity <" +
        " (select count(*) from boarding_tenancy x where x.room_id=r.id and x.moved_out_on is null))";
    private static final String NO_ROOMS = "not exists (select 1 from boarding_room r where r.household_id=h.id and r.status='ACTIVE')";
    private static final String UNDECLARED = "exists (select 1 from boarding_tenancy t where " + CURRENT + " and t.declared_on is null)";
    private static final String ANY_EXPIRING = "exists (select 1 from boarding_tenancy t where " + CURRENT + " and " + EXPIRING + ")";

    private static final String COLUMNS =
        "h.id, h.code, h.raw_address, h.business_name, h.representative_name, h.phone, h.license_type, h.license_number," +
        " h.license_expiry, " +
        FacilityService.EXPIRY +
        " license_expiry_on, h.hamlet_id, (select name from public.hamlet x where x.id=h.hamlet_id) hamlet_name," +
        " (select count(*) from boarding_room r where r.household_id=h.id and r.status='ACTIVE') room_count," +
        " (select coalesce(sum(r.capacity),0) from boarding_room r where r.household_id=h.id and r.status='ACTIVE') capacity_total," +
        " (select count(*) from boarding_tenancy t where " +
        CURRENT +
        ") tenant_count," +
        " (select count(*) from boarding_tenancy t where " +
        CURRENT +
        " and t.declared_on is null) undeclared_count," +
        " (select count(*) from boarding_tenancy t where " +
        CURRENT +
        " and " +
        EXPIRING +
        ") expiring_count," +
        " (select count(*) from boarding_room r where r.household_id=h.id and r.status='ACTIVE' and r.capacity <" +
        "  (select count(*) from boarding_tenancy x where x.room_id=r.id and x.moved_out_on is null)) over_capacity_rooms";

    private final JdbcTemplate db;
    private final RosterService roster;
    private final RosterCrypto crypto;
    private final RbacService rbac;

    public BoardingHouseService(JdbcTemplate db, RosterService roster, RosterCrypto crypto, RbacService rbac) {
        this.db = db;
        this.roster = roster;
        this.crypto = crypto;
        this.rbac = rbac;
    }

    /** The boarding house in the caller's hamlet (and the permission when given); any other household looks absent. */
    private Map<String, Object> house(UUID id, String permission) {
        var row = roster.requireHousehold(id, permission);
        if (!TYPE.equals(Objects.toString(row.get("type"), ""))) throw new ResponseStatusException(
            HttpStatus.NOT_FOUND,
            "Hộ này không phải nhà trọ / cơ sở lưu trú"
        );
        return row;
    }

    private static long hamletOf(Map<String, Object> house) {
        return ((Number) house.get("hamlet_id")).longValue();
    }

    // ---- list and summary -------------------------------------------------------------------------------------------

    private record Where(String text, List<Object> args) {}

    private Where where(Map<String, String> filter) {
        var text = new StringBuilder("h.hamlet_id=any(?::bigint[]) and " + TYPE_SQL);
        var args = new ArrayList<Object>(List.of(RosterService.idArray(roster.scopeHamlets())));
        switch (filter.getOrDefault("due", "")) {
            case "" -> {
            }
            case "UNDECLARED" -> text.append(" and ").append(UNDECLARED);
            case "EXPIRING" -> text.append(" and ").append(ANY_EXPIRING);
            case "OVER_CAPACITY" -> text.append(" and ").append(OVER_CAPACITY);
            case "NO_ROOMS" -> text.append(" and ").append(NO_ROOMS);
            case "LICENSE" -> text.append(" and ").append(FacilityService.EXPIRY).append(" <= ").append(SOON);
            default -> throw bad("Bộ lọc không hợp lệ");
        }
        String search = filter.getOrDefault("search", "").strip();
        if (!search.isEmpty()) {
            if (search.length() > 100) throw bad("Từ khóa tối đa 100 ký tự");
            // Every word must match the house (name, address, owner, licence) or one of its current tenants; a full identity
            // number finds the house its holder stays in.
            for (String word : SearchText.fold(search).split("\\s+")) {
                String like = "%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
                text.append(" and (")
                    .append(SearchText.foldedSql("h.business_name"))
                    .append(" like ? or ")
                    .append(SearchText.foldedSql("h.raw_address"))
                    .append(" like ? or ")
                    .append(SearchText.foldedSql("h.representative_name"))
                    .append(" like ? or lower(coalesce(h.license_number,'')) like ?")
                    .append(" or exists (select 1 from boarding_tenancy t where ")
                    .append(CURRENT)
                    .append(" and ")
                    .append(SearchText.foldedSql("t.full_name"))
                    .append(" like ?)");
                for (int i = 0; i < 5; i++) args.add(like);
                if (word.matches("[0-9]{9,12}")) {
                    text.append(" or exists (select 1 from boarding_tenancy t where ").append(CURRENT).append(" and t.identity_lookup=?)");
                    args.add(crypto.lookup(word));
                }
                text.append(")");
            }
        }
        return new Where(text.toString(), args);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> list(Map<String, String> filter) {
        roster.authorize(null);
        int page = page(filter.getOrDefault("page", "0"));
        var where = where(filter);
        String from = " from tc2_roster.household h where " + where.text();
        long total = db.queryForObject("select count(*)" + from, Long.class, where.args().toArray());
        var args = new ArrayList<>(where.args());
        args.add((long) page * PAGE_SIZE);
        var items = db.queryForList(
            "select " + COLUMNS + from + " order by h.business_name nulls last, h.raw_address, h.id limit " + PAGE_SIZE + " offset ?",
            args.toArray()
        );
        LocalDate today = LocalDate.now();
        for (var row : items) FacilityService.flags(row, today);
        return new LinkedHashMap<>(Map.of("items", items, "total", total, "page", page, "pageSize", PAGE_SIZE));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> summary() {
        roster.authorize(null);
        var result = new LinkedHashMap<String, Object>(
            db.queryForMap(
                "select count(*) total, count(*) filter (where " +
                    UNDECLARED +
                    ") undeclared, count(*) filter (where " +
                    ANY_EXPIRING +
                    ") expiring, count(*) filter (where " +
                    OVER_CAPACITY +
                    ") over_capacity, count(*) filter (where " +
                    NO_ROOMS +
                    ") no_rooms, count(*) filter (where " +
                    FacilityService.EXPIRY +
                    " <= " +
                    SOON +
                    ") license_due," +
                    " coalesce(sum((select count(*) from boarding_tenancy t where " +
                    CURRENT +
                    ")),0) tenants from tc2_roster.household h where h.hamlet_id=any(?::bigint[]) and " +
                    TYPE_SQL,
                RosterService.idArray(roster.scopeHamlets())
            )
        );
        result.put("warningDays", EXPIRY_WARNING_DAYS);
        result.put("canManage", has(PERMISSION));
        return result;
    }

    /** Current tenants of every boarding house matching the filter (up to {@link #EXPORT_LIMIT}), for the printed list. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> tenantsForExport(Map<String, String> filter) {
        roster.authorize(null);
        var where = where(filter);
        var rows = db.queryForList(
            "select t.full_name, t.birth_year, t.gender, t.identity_ciphertext, t.phone, t.home_address, t.workplace, t.moved_in_on," +
                " t.expected_until, t.declared_on, " +
                TEMPORARY_UNTIL +
                " temporary_until, r.code room_code, h.business_name, h.raw_address" +
                " from tc2_roster.household h join boarding_tenancy t on " +
                CURRENT +
                " join boarding_room r on r.id=t.room_id where " +
                where.text() +
                " order by h.business_name nulls last, h.raw_address, h.id, lower(r.code), t.full_name limit " +
                EXPORT_LIMIT,
            where.args().toArray()
        );
        LocalDate today = LocalDate.now();
        for (var row : rows) {
            mask(row);
            tenancyFlags(row, today);
        }
        return rows;
    }

    private boolean has(String permission) {
        if (rbac.global()) return true;
        try {
            rbac.permission(permission);
            return true;
        } catch (AccessDeniedException e) {
            return false;
        }
    }

    // ---- detail -----------------------------------------------------------------------------------------------------

    // Writable: opening a record is written to the audit log in the same transaction.
    @Transactional
    public Map<String, Object> detail(UUID id) {
        house(id, null);
        var row = db.queryForMap("select " + COLUMNS + " from tc2_roster.household h where h.id=?", id);
        LocalDate today = LocalDate.now();
        FacilityService.flags(row, today);
        var rooms = db.queryForList(
            "select id, code, floor, area_m2, capacity, status, notes, updated_at from boarding_room where household_id=?" +
                " order by status, floor nulls last, lower(code)",
            id
        );
        var tenancies = db.queryForList(
            "select t.*, " +
                TEMPORARY_UNTIL +
                " temporary_until from boarding_tenancy t where t.household_id=? order by t.moved_out_on desc nulls first, t.moved_in_on desc, t.full_name",
            id
        );
        var byRoom = new LinkedHashMap<Object, List<Map<String, Object>>>();
        var codes = new HashMap<Object, Object>();
        for (var room : rooms) {
            byRoom.put(room.get("id"), new ArrayList<>());
            codes.put(room.get("id"), room.get("code"));
        }
        var history = new ArrayList<Map<String, Object>>();
        for (var t : tenancies) {
            mask(t);
            t.put("room_code", codes.get(t.get("room_id")));
            if (t.get("moved_out_on") == null) {
                tenancyFlags(t, today);
                byRoom.computeIfAbsent(t.get("room_id"), k -> new ArrayList<>()).add(t);
            } else history.add(t);
        }
        for (var room : rooms) {
            var current = byRoom.get(room.get("id"));
            room.put("tenants", current);
            room.put("occupied", current.size());
            room.put("over_capacity", current.size() > ((Number) room.get("capacity")).intValue());
        }
        row.put("rooms", rooms);
        row.put("history", history);
        row.put("warningDays", EXPIRY_WARNING_DAYS);
        row.put("canManage", has(PERMISSION));
        // Employees and violations shown on the same record are edited under the establishment permission.
        row.put("canManageFacilities", has("canManageFacilities"));
        rbac.audit("read", "boarding:" + id, Map.of());
        return row;
    }

    private void mask(Map<String, Object> tenancy) {
        Object cipher = tenancy.remove("identity_ciphertext");
        tenancy.remove("identity_lookup");
        tenancy.put("identity_masked", cipher == null ? null : CccdProtection.mask(crypto.decrypt(cipher.toString())));
    }

    private static LocalDate localDate(Object value) {
        return value instanceof java.sql.Date d ? d.toLocalDate() : value == null ? null : LocalDate.parse(value.toString());
    }

    /** Flags of a current stay: not declared yet, and whether it ends (or its temporary residence ends) soon or already ended. */
    static void tenancyFlags(Map<String, Object> t, LocalDate today) {
        LocalDate soon = today.plusDays(EXPIRY_WARNING_DAYS);
        LocalDate expected = localDate(t.get("expected_until"));
        LocalDate temporary = localDate(t.get("temporary_until"));
        LocalDate ends = expected == null ? temporary : temporary == null || expected.isBefore(temporary) ? expected : temporary;
        t.put("undeclared", t.get("declared_on") == null);
        t.put("ends_on", ends);
        t.put("expired", ends != null && ends.isBefore(today));
        t.put("expiring", ends != null && !ends.isBefore(today) && !ends.isAfter(soon));
    }

    // ---- rooms ------------------------------------------------------------------------------------------------------

    private String actor() {
        Object name = rbac.current().get("fullName");
        return name == null || name.toString().isBlank() ? rbac.subject() : name.toString();
    }

    private record Room(String code, Integer floor, BigDecimal area, int capacity, String notes) {}

    private static Room room(Map<String, Object> d) {
        String code = text(d, "code", 50);
        if (code.isBlank()) throw bad("Nhập số / tên phòng");
        Integer floor = integer(d, "floor", "Tầng");
        if (floor != null && (floor < 0 || floor > 20)) throw bad("Tầng phải từ 0 đến 20");
        BigDecimal area = null;
        if (!s(d, "area").isEmpty()) {
            try {
                area = new BigDecimal(s(d, "area").replace(',', '.'));
            } catch (NumberFormatException e) {
                throw bad("Diện tích phải là số");
            }
            if (area.signum() <= 0 || area.compareTo(BigDecimal.valueOf(10000)) >= 0) throw bad("Diện tích không hợp lệ");
            area = area.setScale(1, java.math.RoundingMode.HALF_UP);
        }
        Integer capacity = integer(d, "capacity", "Số người tối đa");
        if (capacity == null) throw bad("Nhập số người tối đa của phòng");
        if (capacity < 1 || capacity > 50) throw bad("Số người tối đa phải từ 1 đến 50");
        return new Room(code, floor, area, capacity, text(d, "notes", 2000));
    }

    private void uniqueCode(UUID house, String code, UUID except) {
        Long same = db.queryForObject(
            "select count(*) from boarding_room where household_id=? and status='ACTIVE' and lower(btrim(code))=lower(btrim(?)) and id<>?",
            Long.class,
            house,
            code,
            except == null ? new UUID(0, 0) : except
        );
        if (same != null && same > 0) throw bad("Đã có phòng \"" + code + "\" đang sử dụng");
    }

    public Map<String, Object> addRoom(UUID id, Map<String, Object> d) {
        var house = house(id, PERMISSION);
        var room = room(d);
        uniqueCode(id, room.code(), null);
        UUID roomId = UUID.randomUUID();
        String actor = actor();
        try {
            db.update(
                "insert into boarding_room(id,household_id,hamlet_id,code,floor,area_m2,capacity,notes,created_by,updated_by) values (?,?,?,?,?,?,?,?,?,?)",
                roomId,
                id,
                hamletOf(house),
                room.code(),
                room.floor(),
                room.area(),
                room.capacity(),
                room.notes(),
                actor,
                actor
            );
        } catch (DuplicateKeyException e) {
            throw bad("Đã có phòng \"" + room.code() + "\" đang sử dụng");
        }
        rbac.audit("boarding-room-add", "boarding:" + id, Map.of("room", roomId.toString()));
        return detail(id);
    }

    /** Edits a room, or closes / reopens it ({@code status}); a room with current tenants cannot be closed. */
    public Map<String, Object> updateRoom(UUID id, UUID roomId, Map<String, Object> d) {
        house(id, PERMISSION);
        var current = roomOf(id, roomId);
        var room = room(d);
        String status = s(d, "status").isEmpty() ? current.get("status").toString() : s(d, "status");
        if (!Set.of("ACTIVE", "CLOSED").contains(status)) throw bad("Trạng thái phòng không hợp lệ");
        if ("CLOSED".equals(status) && occupants(roomId) > 0) throw bad("Phòng còn người ở; đăng ký chuyển đi trước khi ngừng sử dụng");
        if ("ACTIVE".equals(status)) uniqueCode(id, room.code(), roomId);
        try {
            db.update(
                "update boarding_room set code=?,floor=?,area_m2=?,capacity=?,notes=?,status=?,updated_at=now(),updated_by=? where id=?",
                room.code(),
                room.floor(),
                room.area(),
                room.capacity(),
                room.notes(),
                status,
                actor(),
                roomId
            );
        } catch (DuplicateKeyException e) {
            throw bad("Đã có phòng \"" + room.code() + "\" đang sử dụng");
        }
        rbac.audit("boarding-room-update", "boarding:" + id, Map.of("room", roomId.toString(), "status", status));
        return detail(id);
    }

    private Map<String, Object> roomOf(UUID house, UUID roomId) {
        var rows = db.queryForList("select * from boarding_room where id=? and household_id=?", roomId, house);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phòng của nhà trọ này");
        return rows.getFirst();
    }

    private long occupants(UUID roomId) {
        Long n = db.queryForObject("select count(*) from boarding_tenancy where room_id=? and moved_out_on is null", Long.class, roomId);
        return n == null ? 0 : n;
    }

    // ---- tenancies --------------------------------------------------------------------------------------------------

    /** Registers a tenant in a room: a resident of this hamlet (details from the roster) or a person typed in. */
    public Map<String, Object> checkIn(UUID id, UUID roomId, Map<String, Object> d) {
        var house = house(id, PERMISSION);
        var room = roomOf(id, roomId);
        if (!"ACTIVE".equals(room.get("status"))) throw bad("Phòng đã ngừng sử dụng");
        String residentText = s(d, "residentId");
        UUID resident = null;
        String name = text(d, "fullName", 255);
        Integer birthYear = null;
        String gender = text(d, "gender", 10);
        if (!residentText.isEmpty()) {
            resident = uuid(residentText);
            roster.requireResident(resident, PERMISSION);
            var person = db.queryForMap("select full_name, birth_year, gender from tc2_roster.resident where id=?", resident);
            name = person.get("full_name").toString();
            birthYear = person.get("birth_year") == null ? null : ((Number) person.get("birth_year")).intValue();
            gender = Objects.toString(person.get("gender"), "");
        } else {
            birthYear = integer(d, "birthYear", "Năm sinh");
            if (birthYear != null && (birthYear < 1900 || birthYear > LocalDate.now().getYear())) throw bad("Năm sinh không hợp lệ");
        }
        if (name.isBlank()) throw bad("Nhập họ tên người thuê");
        if (!gender.isEmpty() && !Set.of("MALE", "FEMALE", "OTHER").contains(gender)) throw bad("Giới tính không hợp lệ");
        String identity = resident == null ? s(d, "identity") : "";
        if (!identity.isEmpty() && !identity.matches("[0-9]{9,12}")) throw bad("Số giấy tờ phải là 9–12 chữ số");
        String lookup = identity.isEmpty() ? null : crypto.lookup(identity);
        var stay = stay(d, null);
        if (stay.movedIn() == null) throw bad("Nhập ngày đến ở");
        notStaying(resident, lookup, null);
        UUID tenancy = UUID.randomUUID();
        String actor = actor();
        db.update(
            "insert into boarding_tenancy(id,household_id,room_id,hamlet_id,resident_id,full_name,birth_year,gender,identity_ciphertext," +
                "identity_lookup,phone,home_address,workplace,moved_in_on,expected_until,declared_on,notes,created_by,updated_by)" +
                " values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            tenancy,
            id,
            roomId,
            hamletOf(house),
            resident,
            name,
            birthYear,
            gender.isEmpty() ? null : gender,
            identity.isEmpty() ? null : crypto.encrypt(identity),
            lookup,
            text(d, "phone", 30),
            text(d, "homeAddress", 500),
            text(d, "workplace", 300),
            stay.movedIn(),
            stay.until(),
            stay.declared(),
            text(d, "notes", 2000),
            actor,
            actor
        );
        rbac.audit("boarding-check-in", "boarding:" + id, Map.of("tenancy", tenancy.toString(), "room", roomId.toString()));
        return detail(id);
    }

    private record Stay(LocalDate movedIn, LocalDate until, LocalDate declared) {}

    /** Stay dates from the form; {@code movedIn} falls back to the recorded one when the form does not change it. */
    private static Stay stay(Map<String, Object> d, LocalDate recordedMoveIn) {
        LocalDate today = LocalDate.now();
        LocalDate movedIn = d.containsKey("movedInOn") ? date(d, "movedInOn", "Ngày đến ở") : recordedMoveIn;
        if (movedIn != null && movedIn.isAfter(today)) throw bad("Ngày đến ở không được ở tương lai");
        LocalDate until = date(d, "expectedUntil", "Ngày dự kiến hết hạn ở");
        if (until != null && movedIn != null && until.isBefore(movedIn)) throw bad("Ngày hết hạn ở trước ngày đến ở");
        LocalDate declared = date(d, "declaredOn", "Ngày khai báo");
        if (declared != null && declared.isAfter(today)) throw bad("Ngày khai báo không được ở tương lai");
        return new Stay(movedIn, until, declared);
    }

    /** One person stays in one room at a time: the same resident or identity number may not have another open stay. */
    private void notStaying(UUID resident, String lookup, UUID except) {
        UUID skip = except == null ? new UUID(0, 0) : except;
        if (resident != null) {
            Long n = db.queryForObject(
                "select count(*) from boarding_tenancy where resident_id=? and moved_out_on is null and id<>?",
                Long.class,
                resident,
                skip
            );
            if (n != null && n > 0) throw bad("Người này đang ở một phòng trọ khác; đăng ký chuyển đi trước");
        }
        if (lookup != null) {
            Long n = db.queryForObject(
                "select count(*) from boarding_tenancy where identity_lookup=? and moved_out_on is null and id<>?",
                Long.class,
                lookup,
                skip
            );
            if (n != null && n > 0) throw bad("Số giấy tờ này đang có lượt ở chưa kết thúc; đăng ký chuyển đi trước");
        }
    }

    private Map<String, Object> tenancyOf(UUID house, UUID tenancy) {
        var rows = db.queryForList("select * from boarding_tenancy where id=? and household_id=?", tenancy, house);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người thuê của nhà trọ này");
        var row = rows.getFirst();
        if (row.get("moved_out_on") != null) throw bad("Người thuê đã chuyển đi");
        return row;
    }

    /** Corrects a current stay: declaration date, expected end, contact details and notes. */
    public Map<String, Object> updateTenancy(UUID id, UUID tenancy, Map<String, Object> d) {
        house(id, PERMISSION);
        var row = tenancyOf(id, tenancy);
        var stay = stay(d, localDate(row.get("moved_in_on")));
        if (stay.movedIn() == null) throw bad("Nhập ngày đến ở");
        db.update(
            "update boarding_tenancy set moved_in_on=?,expected_until=?,declared_on=?,phone=?,home_address=?,workplace=?,notes=?," +
                "updated_at=now(),updated_by=? where id=?",
            stay.movedIn(),
            stay.until(),
            stay.declared(),
            text(d, "phone", 30),
            text(d, "homeAddress", 500),
            text(d, "workplace", 300),
            text(d, "notes", 2000),
            actor(),
            tenancy
        );
        rbac.audit("boarding-tenancy-update", "boarding:" + id, Map.of("tenancy", tenancy.toString()));
        return detail(id);
    }

    private LocalDate leaving(Map<String, Object> d, Map<String, Object> row, String label) {
        LocalDate on = date(d, "date", label);
        if (on == null) throw bad("Nhập " + label.toLowerCase(Locale.ROOT));
        if (on.isAfter(LocalDate.now())) throw bad(label + " không được ở tương lai");
        if (on.isBefore(localDate(row.get("moved_in_on")))) throw bad(label + " trước ngày đến ở");
        return on;
    }

    /** Records that a tenant moved out; the stay and its history stay. */
    public Map<String, Object> moveOut(UUID id, UUID tenancy, Map<String, Object> d) {
        house(id, PERMISSION);
        var row = tenancyOf(id, tenancy);
        LocalDate on = leaving(d, row, "Ngày chuyển đi");
        db.update(
            "update boarding_tenancy set moved_out_on=?,notes=case when ?='' then notes else ? end,updated_at=now(),updated_by=? where id=?",
            on,
            text(d, "notes", 2000),
            text(d, "notes", 2000),
            actor(),
            tenancy
        );
        rbac.audit("boarding-move-out", "boarding:" + id, Map.of("tenancy", tenancy.toString()));
        return detail(id);
    }

    /** Moves a tenant to another room of the same house: the old stay ends and a new one starts on the same day. */
    public Map<String, Object> moveRoom(UUID id, UUID tenancy, Map<String, Object> d) {
        house(id, PERMISSION);
        var row = tenancyOf(id, tenancy);
        UUID target = uuid(s(d, "roomId"));
        if (target.equals(row.get("room_id"))) throw bad("Người thuê đang ở phòng này");
        var room = roomOf(id, target);
        if (!"ACTIVE".equals(room.get("status"))) throw bad("Phòng đã ngừng sử dụng");
        LocalDate on = leaving(d, row, "Ngày chuyển phòng");
        String actor = actor();
        db.update("update boarding_tenancy set moved_out_on=?,updated_at=now(),updated_by=? where id=?", on, actor, tenancy);
        UUID next = UUID.randomUUID();
        db.update(
            "insert into boarding_tenancy(id,household_id,room_id,hamlet_id,resident_id,full_name,birth_year,gender,identity_ciphertext," +
                "identity_lookup,phone,home_address,workplace,moved_in_on,expected_until,declared_on,notes,created_by,updated_by)" +
                " select ?,household_id,?,hamlet_id,resident_id,full_name,birth_year,gender,identity_ciphertext,identity_lookup,phone," +
                "home_address,workplace,?,case when expected_until>=? then expected_until end,declared_on,notes,?,? from boarding_tenancy where id=?",
            next,
            target,
            on,
            on,
            actor,
            actor,
            tenancy
        );
        rbac.audit(
            "boarding-move-room",
            "boarding:" + id,
            Map.of("tenancy", tenancy.toString(), "next", next.toString(), "room", target.toString())
        );
        return detail(id);
    }

    // ---- helpers ----------------------------------------------------------------------------------------------------

    private static String s(Map<String, ?> d, String key) {
        return Objects.toString(d.get(key), "").strip();
    }

    private static String text(Map<String, ?> d, String key, int max) {
        String value = s(d, key);
        if (value.length() > max) throw bad("Quá dài (tối đa " + max + " ký tự): " + key);
        return value;
    }

    private static Integer integer(Map<String, ?> d, String key, String label) {
        String value = s(d, key);
        if (value.isEmpty()) return null;
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            throw bad(label + " phải là số nguyên");
        }
    }

    private static LocalDate date(Map<String, ?> d, String key, String label) {
        String value = s(d, key);
        if (value.isEmpty()) return null;
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            throw bad(label + " không hợp lệ");
        }
    }

    private static UUID uuid(String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            throw bad("Mã hồ sơ không hợp lệ");
        }
    }

    private static int page(String value) {
        try {
            int page = Integer.parseInt(value);
            if (page < 0) throw bad("Trang không hợp lệ");
            return page;
        } catch (NumberFormatException e) {
            throw bad("Trang không hợp lệ");
        }
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
