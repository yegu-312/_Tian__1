package com.example.fished.sim;

import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class SamplePersistenceTest {
    private final SimulationEngine engine = new SimulationEngine(1, SimParams.defaults(),
            StrategyParams.defaults(), 1, 7200, LocalDateTime.of(2026, 12, 23, 5, 0), 6);

    @Test
    void negativeHistoryDoesNotTriggerResetOrRewrite() {
        engine.preloadHistory(List.of(new DoPoint(-180, 6, 20, false), new DoPoint(-30, 5, 20, false)));
        engine.tick();
        assertTrue(engine.unpersistedSamples().isEmpty());
    }

    @Test
    void firstLiveSampleAtMinuteZeroIsRetriedUntilAcknowledged() {
        engine.preloadHistory(List.of(new DoPoint(-180, 5, 20, false)));
        engine.tick();
        var batch = engine.unpersistedSamples();
        assertEquals(1, batch.size());
        assertEquals(0, batch.get(0).minuteOffset());
        assertEquals(batch, engine.unpersistedSamples());
        engine.markPersisted(batch.get(0));
        assertTrue(engine.unpersistedSamples().isEmpty());
        engine.reset();
        engine.tick();
        assertEquals(1, engine.unpersistedSamples().size());
    }
}
