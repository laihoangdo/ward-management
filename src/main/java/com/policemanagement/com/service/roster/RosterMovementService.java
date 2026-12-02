package com.policemanagement.com.service.roster;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * "Biến động địa bàn": how many people moved in or out, registered a temporary residence or started/ended a boarding
 * tenancy, per day, week or month, in the caller's hamlet view. Every figure counts distinct people, so it always equals the
 * number of rows of the list it opens. Moves are dated by when an officer recorded them (no real move date is stored);
 * temporary residence and tenancies by the date on the record. Every SQL condition is fixed text in this class.
 */
@Service
@Transactional(readOnly = true)
public class RosterMovementService {

    static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    static final int BUCKETS = 8;
    static final int PAGE_SIZE = 30;
    /** Newest first; the person id last makes the order total, so consecutive pages never repeat or skip anyone. */
    static final String ITEMS_ORDER = "e.d desc, full_name, e.p";

    /**
     * One figure: its source rows ({@code from}, alias {@code x}), the day each row counts on, the person it is about, the
     * household, and the extra column a list row shows. {@code basis} tells the screen which date the figure uses.
     */
    record Metric(String key, String label, String basis, String from, String date, String person, String household, String detail) {}

    static final List<Metric> METRICS = List.of(
        new Metric(
            "MOVED_IN",
            "Nhân khẩu chuyển đến",
            "RECORDED",
            "tc2_roster.change_event x where x.entity_type='household_membership' and x.operation='INSERT' and x.change_kind='MEMBER_ADDED'",
            "x.recorded_at::date",
            "(x.after_data->>'resident_id')::uuid",
            "(x.after_data->>'household_id')::uuid",
            "x.reason"
        ),
        new Metric(
            "MOVED_OUT",
            "Nhân khẩu chuyển đi",
            "RECORDED",
            "tc2_roster.change_event x where x.entity_type='residence_record' and x.change_kind='RESIDENCE_ENDED'",
            "x.recorded_at::date",
            "(coalesce(x.after_data,x.before_data)->>'resident_id')::uuid",
            "(coalesce(x.after_data,x.before_data)->>'household_id')::uuid",
            "x.reason"
        ),
        new Metric(
            "TEMPORARY_NEW",
            "Tạm trú đăng ký mới",
            "DOCUMENT",
            "tc2_roster.residence_record x where x.record_kind='TEMPORARY'",
            "x.registration_date",
            "x.resident_id",
            "x.household_id",
            "x.registration_form"
        ),
        new Metric(
            "TENANT_IN",
            "Người thuê trọ đến",
            "DOCUMENT",
            "boarding_tenancy x where true",
            "x.moved_in_on",
            "x.id",
            "x.household_id",
            "(select r.code from boarding_room r where r.id=x.room_id)"
        ),
        new Metric(
            "TENANT_OUT",
            "Người thuê trọ đi",
            "DOCUMENT",
            "boarding_tenancy x where true",
            "x.moved_out_on",
            "x.id",
            "x.household_id",
            "(select r.code from boarding_room r where r.id=x.room_id)"
        )
    );

    static final List<String> METRIC_KEYS = METRICS.stream().map(Metric::key).toList();

    private final JdbcTemplate db;
    private final RosterService roster;

    public RosterMovementService(JdbcTemplate db, RosterService roster) {
        this.db = db;
        this.roster = roster;
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    static int days(String period) {
        return switch (period) {
            case "DAY" -> 1;
            case "WEEK" -> 7;
            case "MONTH" -> 30;
            default -> throw bad("Kỳ không hợp lệ");
        };
    }

    /** {@link #BUCKETS} back-to-back periods, oldest first, the last one ending today; each is {@code [from, to]} inclusive. */
    static List<LocalDate[]> buckets(String period, LocalDate today) {
        int length = days(period);
        var result = new ArrayList<LocalDate[]>();
        for (int i = BUCKETS - 1; i >= 0; i--) {
            LocalDate to = today.minusDays((long) i * length);
            result.add(new LocalDate[] { to.minusDays(length - 1L), to });
        }
        return result;
    }

    static Metric metric(String key) {
        return METRICS.stream()
            .filter(m -> m.key().equals(key))
            .findFirst()
            .orElseThrow(() -> bad("Chỉ số không hợp lệ"));
    }

    private static LocalDate date(String value) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException | NullPointerException e) {
            throw bad("Ngày không hợp lệ");
        }
    }

    public Map<String, Object> movement(String period) {
        roster.authorize(null);
        String hamlets = RosterService.idArray(roster.scopeHamlets());
        var buckets = buckets(period, LocalDate.now(ZONE));
        LocalDate start = buckets.get(0)[0];
        LocalDate end = buckets.get(BUCKETS - 1)[1];
        int length = days(period);
        var metrics = new ArrayList<Map<String, Object>>();
        for (var m : METRICS) {
            long[] series = new long[BUCKETS];
            db.query(
                "select ((d - ?::date) / ?)::int idx, count(distinct p) from (select " +
                    m.date() +
                    " d, " +
                    m.person() +
                    " p from " +
                    m.from() +
                    " and x.hamlet_id=any(?::bigint[])) t where d between ?::date and ?::date and p is not null group by 1",
                rs -> {
                    int idx = rs.getInt(1);
                    if (idx >= 0 && idx < BUCKETS) series[idx] = rs.getLong(2);
                },
                start,
                length,
                hamlets,
                start,
                end
            );
            var row = new LinkedHashMap<String, Object>();
            row.put("key", m.key());
            row.put("label", m.label());
            row.put("basis", m.basis());
            row.put("series", series);
            metrics.add(row);
        }
        var result = new LinkedHashMap<String, Object>();
        result.put("period", period);
        result.put("timezone", ZONE.getId());
        result.put(
            "buckets",
            buckets
                .stream()
                .map(b -> Map.of("from", b[0].toString(), "to", b[1].toString()))
                .toList()
        );
        result.put("metrics", metrics);
        result.put(
            "unvisited",
            db.queryForObject(
                "select count(*) from tc2_roster.household h where h.hamlet_id=any(?::bigint[]) and " +
                    RosterService.householdDueSql("UNVISITED").orElseThrow(),
                Long.class,
                hamlets
            )
        );
        result.put("unvisitedDays", RosterService.UNVISITED_DAYS);
        return result;
    }

    /** People behind one figure for {@code [from, to]}: the latest row of each person, newest first. */
    public Map<String, Object> items(String key, String from, String to, int page) {
        var m = metric(key);
        LocalDate start = date(from);
        LocalDate end = date(to);
        if (start.isAfter(end) || page < 0) throw bad("Khoảng ngày không hợp lệ");
        roster.authorize(null);
        String hamlets = RosterService.idArray(roster.scopeHamlets());
        String rows =
            "select distinct on (p) p, d, hh, detail from (select " +
            m.person() +
            " p, " +
            m.date() +
            " d, " +
            m.household() +
            " hh, " +
            m.detail() +
            " detail from " +
            m.from() +
            " and x.hamlet_id=any(?::bigint[])) t where d between ?::date and ?::date and p is not null order by p, d desc";
        long total = db.queryForObject("select count(*) from (" + rows + ") c", Long.class, hamlets, start, end);
        boolean tenant = key.startsWith("TENANT_");
        String name = tenant
            ? "(select t.full_name from boarding_tenancy t where t.id=e.p)"
            : "(select r.full_name from tc2_roster.resident r where r.id=e.p)";
        var items = db.queryForList(
            "select e.p person, e.d date, e.detail, " +
                name +
                " full_name, h.id household_id, h.code household_code, coalesce(h.business_name, h.raw_address) address" +
                " from (" +
                rows +
                ") e left join tc2_roster.household h on h.id=e.hh order by " +
                ITEMS_ORDER +
                " limit ? offset ?",
            hamlets,
            start,
            end,
            PAGE_SIZE,
            (long) page * PAGE_SIZE
        );
        var shaped = new ArrayList<Map<String, Object>>();
        for (var row : items) {
            var item = new LinkedHashMap<String, Object>();
            item.put(tenant ? "tenancyId" : "residentId", row.get("person"));
            item.put("fullName", row.get("full_name"));
            item.put("householdId", row.get("household_id"));
            item.put("householdCode", row.get("household_code"));
            item.put("address", row.get("address"));
            item.put("date", String.valueOf(row.get("date")));
            item.put("detail", row.get("detail"));
            shaped.add(item);
        }
        return Map.of("items", shaped, "total", total, "page", page);
    }
}
