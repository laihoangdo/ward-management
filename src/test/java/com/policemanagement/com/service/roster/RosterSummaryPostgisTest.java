package com.policemanagement.com.service.roster;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.policemanagement.com.service.rbac.RbacService;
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
 * Summary counts of the household and resident lists against the migrated PostGIS database (default
 * localhost:5433/Monolithic), scoped to one hamlet like an officer assigned to a single hamlet. Every test runs inside a
 * transaction that is always rolled back. Enable with RUN_POSTGIS_PATROL_TESTS=true; override the connection with
 * POSTGIS_TEST_URL, POSTGIS_TEST_USER and POSTGIS_TEST_PASSWORD.
 */
@EnabledIfEnvironmentVariable(named = "RUN_POSTGIS_PATROL_TESTS", matches = "true")
class RosterSummaryPostgisTest {

    private JdbcTemplate db;
    private TransactionTemplate tx;
    private RosterService service;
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
        service = spy(new RosterService(db, new ObjectMapper(), mock(RosterCrypto.class), mock(RbacService.class)));
        doNothing().when(service).authorize(any());
        doReturn(List.of(hamlet)).when(service).scopeHamlets();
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

    private long count(Object value) {
        return ((Number) value).longValue();
    }

    private long householdTotal(String due) {
        return count(service.households("", 0, "", "", due).get("total"));
    }

    private long residentTotal(Map<String, String> params) {
        return count(service.residents(ResidentFilter.parse(params), 0).get("total"));
    }

    @Test
    void householdSummaryTotalEqualsUnfilteredList() {
        rolledBack(() -> {
            assertEquals(householdTotal(""), count(service.householdSummary().get("total")));
            return null;
        });
    }

    @Test
    void householdSummaryMatchesListTotalsForEachDue() {
        rolledBack(() -> {
            var summary = service.householdSummary();
            assertEquals(householdTotal("HEAD_CONFLICT"), count(summary.get("headConflict")));
            assertEquals(householdTotal("UNVISITED"), count(summary.get("unvisited")));
            assertEquals(householdTotal("TEMPORARY_EXPIRING"), count(summary.get("temporaryExpiring")));
            assertEquals(30, summary.get("warningDays"));
            assertEquals(30, summary.get("unvisitedDays"));
            return null;
        });
    }

    @Test
    void residentSummaryMatchesListForEachTile() {
        rolledBack(() -> {
            var summary = service.residentSummary();
            assertEquals(residentTotal(Map.of()), count(summary.get("total")));
            assertEquals(residentTotal(Map.of("kind", "PERMANENT", "status", "ACTIVE")), count(summary.get("permanent")));
            assertEquals(residentTotal(Map.of("kind", "TEMPORARY", "status", "ACTIVE")), count(summary.get("temporary")));
            assertEquals(residentTotal(Map.of("expiringDays", "30")), count(summary.get("temporaryExpiring")));
            assertEquals(30, summary.get("warningDays"));
            return null;
        });
    }

    @Test
    void unvisitedDropsAfterAVisitIsRecorded() {
        rolledBack(() -> {
            long before = count(service.householdSummary().get("unvisited"));
            var mirror = db.queryForMap(
                "select p.id, p.hamlet_id from public.household p join tc2_roster.household h on h.id=p.roster_id" +
                    " where h.hamlet_id=? and not exists(select 1 from household_visit v where v.household_id=p.id" +
                    " and v.observed_at>now()-interval '30 days') order by p.id limit 1",
                hamlet
            );
            db.update(
                "insert into household_visit(id,request_id,household_id,hamlet_id,outcome,officer,officer_subject) values (?,?,?,?,'PRESENT','test','test')",
                UUID.randomUUID(),
                UUID.randomUUID(),
                mirror.get("id"),
                mirror.get("hamlet_id")
            );
            assertEquals(before - 1, count(service.householdSummary().get("unvisited")));
            return null;
        });
    }
}
