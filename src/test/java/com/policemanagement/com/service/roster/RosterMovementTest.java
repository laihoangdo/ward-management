package com.policemanagement.com.service.roster;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class RosterMovementTest {

    @Test
    void daysPerPeriod() {
        assertEquals(1, RosterMovementService.days("DAY"));
        assertEquals(7, RosterMovementService.days("WEEK"));
        assertEquals(30, RosterMovementService.days("MONTH"));
        var e = assertThrows(ResponseStatusException.class, () -> RosterMovementService.days("YEAR"));
        assertEquals(HttpStatus.BAD_REQUEST, e.getStatusCode());
    }

    @Test
    void bucketsAreEightContiguousPeriodsEndingToday() {
        var buckets = RosterMovementService.buckets("WEEK", LocalDate.parse("2026-12-02"));
        assertEquals(8, buckets.size());
        assertArrayEquals(new LocalDate[] { LocalDate.parse("2026-11-26"), LocalDate.parse("2026-12-02") }, buckets.get(7));
        assertArrayEquals(new LocalDate[] { LocalDate.parse("2026-10-08"), LocalDate.parse("2026-10-14") }, buckets.get(0));
        for (int i = 1; i < 8; i++) assertEquals(buckets.get(i - 1)[1].plusDays(1), buckets.get(i)[0]);
    }

    @Test
    void dayBucketsAreSingleDays() {
        var buckets = RosterMovementService.buckets("DAY", LocalDate.parse("2026-12-02"));
        assertArrayEquals(new LocalDate[] { LocalDate.parse("2026-12-02"), LocalDate.parse("2026-12-02") }, buckets.get(7));
        assertEquals(LocalDate.parse("2026-11-25"), buckets.get(0)[0]);
    }

    @Test
    void listOrderEndsWithThePersonSoPagesNeverOverlap() {
        assertEquals("e.d desc, full_name, e.p", RosterMovementService.ITEMS_ORDER);
    }

    @Test
    void unknownMetricIsBadRequest() {
        var e = assertThrows(ResponseStatusException.class, () -> RosterMovementService.metric("DROP TABLE"));
        assertEquals(HttpStatus.BAD_REQUEST, e.getStatusCode());
        assertEquals("MOVED_IN", RosterMovementService.metric("MOVED_IN").key());
    }
}
