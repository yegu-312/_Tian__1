package com.example.fished.service;

import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import java.util.HashSet;
import static org.junit.jupiter.api.Assertions.*;

class RegionServiceTest {
    @Test
    void rollingIntervalsMatchBothSampleFrequenciesWithoutPartialBuckets() {
        var now = LocalDateTime.of(2026, 12, 23, 5, 33, 17);
        var sparse = new HashSet<LocalDateTime>();
        var dense = new HashSet<LocalDateTime>();
        for (int i = 0; i < 1440; i++) {
            var end = RegionService.intervalEnd(now.minusMinutes(i), now);
            dense.add(end);
            if (i % 120 == 101) sparse.add(end);
        }
        assertEquals(12, sparse.size());
        assertEquals(sparse, dense);
        assertEquals(now, RegionService.intervalEnd(now, now));
        assertEquals(now.minusHours(2), RegionService.intervalEnd(now.minusHours(2), now));
        assertNull(RegionService.intervalEnd(now.minusHours(24), now));
        assertNull(RegionService.intervalEnd(now.plusSeconds(1), now));
    }
}
