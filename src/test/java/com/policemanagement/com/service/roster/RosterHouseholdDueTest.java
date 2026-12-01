package com.policemanagement.com.service.roster;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class RosterHouseholdDueTest {

    @Test
    void headConflictSelectsHouseholdsWhoseRepresentativeNeedsReconciling() {
        assertEquals("h.verification_status='HEAD_CONFLICT'", RosterService.householdDueSql("HEAD_CONFLICT").orElseThrow());
    }

    @Test
    void unvisitedLooksForAnyVisitInTheLastThirtyDaysThroughTheLegacyMirror() {
        String sql = RosterService.householdDueSql("UNVISITED").orElseThrow();
        assertTrue(sql.startsWith("not exists("), sql);
        assertTrue(sql.contains("p.roster_id=h.id"), sql);
        assertTrue(sql.contains("interval '30 days'"), sql);
    }

    @Test
    void temporaryExpiringLooksThirtyDaysAheadOnTemporaryRecords() {
        String sql = RosterService.householdDueSql("TEMPORARY_EXPIRING").orElseThrow();
        assertTrue(sql.contains("record_kind='TEMPORARY'"), sql);
        assertTrue(sql.contains("current_date+30"), sql);
    }

    @Test
    void emptyDueMeansNoFilter() {
        assertTrue(RosterService.householdDueSql("").isEmpty());
    }

    @Test
    void unknownDueIsABadRequest() {
        var e = assertThrows(ResponseStatusException.class, () -> RosterService.householdDueSql("X; drop table household"));
        assertEquals(HttpStatus.BAD_REQUEST, e.getStatusCode());
    }

    @Test
    void thresholdsAreThirtyDays() {
        assertEquals(30, RosterService.HOUSEHOLD_WARNING_DAYS);
        assertEquals(30, RosterService.UNVISITED_DAYS);
    }
}
