package com.policemanagement.com.service.roster;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.policemanagement.com.service.rbac.RbacService;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

/**
 * Movement counts and lists against the migrated PostGIS database (default localhost:5433/Monolithic), scoped to one hamlet.
 * Every test runs inside a transaction that is always rolled back. Enable with RUN_POSTGIS_PATROL_TESTS=true.
 */
@EnabledIfEnvironmentVariable(named = "RUN_POSTGIS_PATROL_TESTS", matches = "true")
class RosterMovementPostgisTest {

    private JdbcTemplate db;
    private TransactionTemplate tx;
    private RosterMovementService service;
    private long hamlet;

    @BeforeEach
    void setup() {
        var ds = new DriverManagerDataSource(
            System.getenv().getOrDefault("POSTGIS_TEST_URL", "jdbc:postgresql://localhost:5433/Monolithic"),
            System.getenv().getOrDefault("POSTGIS_TEST_USER", "Monolithic"),
            System.getenv().getOrDefault("POSTGIS_TEST_PASSWORD", "")
        );
        db = new JdbcTemplate(ds);
        tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
        hamlet = db.queryForObject(
            "select hamlet_id from tc2_roster.household group by hamlet_id order by count(*) desc limit 1",
            Long.class
        );
        var roster = spy(new RosterService(db, new ObjectMapper(), mock(RosterCrypto.class), mock(RbacService.class)));
        doNothing().when(roster).authorize(any());
        doReturn(List.of(hamlet)).when(roster).scopeHamlets();
        service = new RosterMovementService(db, roster);
    }

    private <T> T rolledBack(Supplier<T> work) {
        return tx.execute(status -> {
            try {
                return work.get();
            } finally {
                status.setRollbackOnly();
            }
        });
    }

    @SuppressWarnings("unchecked")
    private long seriesAt(Map<String, Object> movement, String key, int index) {
        var metric = ((List<Map<String, Object>>) movement.get("metrics"))
            .stream()
            .filter(m -> key.equals(m.get("key")))
            .findFirst()
            .orElseThrow();
        return ((long[]) metric.get("series"))[index];
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> bucket(Map<String, Object> movement, int index) {
        return ((List<Map<String, Object>>) movement.get("buckets")).get(index);
    }

    @Test
    void eachSeriesValueMatchesItemsTotalForTheSameBucket() {
        rolledBack(() -> {
            for (String period : List.of("WEEK", "MONTH")) {
                var movement = service.movement(period);
                for (String key : RosterMovementService.METRIC_KEYS)
                    for (int i : new int[] { 0, 7 }) {
                        var b = bucket(movement, i);
                        long total = (
                            (Number) service.items(key, b.get("from").toString(), b.get("to").toString(), 0).get("total")
                        ).longValue();
                        assertEquals(total, seriesAt(movement, key, i), period + " " + key + " bucket " + i);
                    }
            }
            return null;
        });
    }

    private UUID memberEvent(String afterJson) {
        db.update(
            "insert into tc2_roster.change_event(hamlet_id,entity_type,entity_id,operation,change_kind,actor,reason,after_data) values (?,'household_membership',?,'INSERT','MEMBER_ADDED','test','',?::jsonb)",
            hamlet,
            UUID.randomUUID(),
            afterJson
        );
        return null;
    }

    @Test
    void aMemberAddedTodayCountsOnceInTodayBucket() {
        rolledBack(() -> {
            long before = seriesAt(service.movement("DAY"), "MOVED_IN", 7);
            var person = db.queryForMap(
                "select r.id resident, m.household_id from tc2_roster.resident r join tc2_roster.household_membership m on m.resident_id=r.id where r.hamlet_id=? limit 1",
                hamlet
            );
            String json = "{\"resident_id\":\"" + person.get("resident") + "\",\"household_id\":\"" + person.get("household_id") + "\"}";
            memberEvent(json);
            memberEvent(json); // the same person twice still counts once
            assertEquals(before + 1, seriesAt(service.movement("DAY"), "MOVED_IN", 7));
            String today = LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toString();
            @SuppressWarnings("unchecked")
            var items = (List<Map<String, Object>>) service.items("MOVED_IN", today, today, 0).get("items");
            assertTrue(items.stream().anyMatch(i -> person.get("resident").equals(i.get("residentId"))));
            return null;
        });
    }

    @Test
    void anEventWithoutResidentIdIsIgnored() {
        rolledBack(() -> {
            long before = seriesAt(service.movement("DAY"), "MOVED_IN", 7);
            memberEvent("{\"household_id\":null}");
            assertEquals(before, seriesAt(service.movement("DAY"), "MOVED_IN", 7));
            return null;
        });
    }
}
