package com.example.fished.sim;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PondStateTest {

    @Test
    void accumulatesSecondsBeforeConvertingToSampleMinutes() {
        LocalDateTime start = LocalDateTime.of(2026, 12, 3, 12, 0);
        PondState state = new PondState(start, 6.0, 25.0);

        state.advance(start.plusSeconds(60), 60);
        assertEquals(1, state.getElapsedMinutes());

        state.advance(start.plusSeconds(120), 60);
        assertEquals(2, state.getElapsedMinutes());
    }
}
