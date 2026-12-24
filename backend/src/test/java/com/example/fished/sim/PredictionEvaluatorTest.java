package com.example.fished.sim;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PredictionEvaluatorTest {
    private static final LocalDateTime START = LocalDateTime.of(2026, 7, 1, 0, 0);
    private static final SimParams SIM = SimParams.defaults();

    @Test
    void reportSeparatesKnownControlReplayFromOpenLoopAndDisclosesLimits() {
        List<DoPoint> history = new ArrayList<>();
        double doValue = 5.2;
        LocalDateTime time = START;
        for (int minute = 0; minute <= 90; minute++) {
            boolean on = minute >= 30;
            history.add(new DoPoint(minute, doValue, 25, on, 7.5, 0.3, time));
            doValue = AeratorScheduler.step(doValue, time, on, 2, SIM);
            time = time.plusMinutes(1);
        }

        PredictionEvaluator.Report report = PredictionEvaluator.evaluate(
                history, SIM, 2, new int[]{30, 60}, 30, 30);

        assertEquals(3, report.scores().get(0).samples());
        assertTrue(report.scores().get(1).openLoopMae() > report.scores().get(1).mae());
        assertEquals(report.series().size(), report.openLoopSeries().size());
        assertTrue(report.validationNote().contains("线上预测准确率"));
    }
}
