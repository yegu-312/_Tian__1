package com.example.fished.sim;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AeratorSchedulerTest {

    private static final SimParams SIM = SimParams.defaults();
    private static final StrategyParams STRATEGY = StrategyParams.defaults();
    private static final LocalDateTime MIDNIGHT = LocalDateTime.of(2026, 7, 1, 0, 0);

    /** 0-8 谷、10-15 与 18-21 峰、其余平 */
    private static String[] types() {
        String[] t = new String[24];
        for (int h = 0; h < 24; h++) {
            t[h] = h < 8 ? "valley" : (h >= 10 && h < 15) || (h >= 18 && h < 21) ? "peak" : "flat";
        }
        return t;
    }

    private static double[] prices(String[] types) {
        double[] p = new double[24];
        for (int h = 0; h < 24; h++) {
            p[h] = switch (types[h]) {
                case "valley" -> 0.3;
                case "peak" -> 1.1;
                default -> 0.65;
            };
        }
        return p;
    }

    private static AeratorScheduler.Plan plan(double startDo) {
        String[] t = types();
        return AeratorScheduler.plan(startDo, false, MIDNIGHT, 24 * 60, 1, SIM, STRATEGY, 1.5, prices(t), t);
    }

    @Test
    void 电价感知策略全程不跌破安全底线() {
        AeratorScheduler.Plan plan = plan(5.0);
        assertEquals(0, plan.smart().minutesBelowFloor());
        assertTrue(plan.smart().minDo() >= STRATEGY.safetyFloor());
    }

    @Test
    void 电价感知策略电费不高于固定阈值且峰电用电更少() {
        AeratorScheduler.Plan plan = plan(5.0);
        assertTrue(plan.smart().cost() <= plan.baseline().cost(),
                "smart=" + plan.smart() + " baseline=" + plan.baseline());
        assertTrue(plan.smart().peakKwh() <= plan.baseline().peakKwh());
        assertTrue(plan.savingRatio() >= 0);
    }

    @Test
    void 高耗氧塘口中电价感知策略安全且明显省钱() {
        SimParams stressed = new SimParams("diurnal", 28.0, 2.0, 3.0, 12.0, 0.6, 0.35, 1.2);
        String[] t = types();
        AeratorScheduler.Plan plan = AeratorScheduler.plan(
                5.0, false, MIDNIGHT, 24 * 60, 1, stressed, STRATEGY, 1.5, prices(t), t);
        String detail = "smart=" + plan.smart() + " baseline=" + plan.baseline();
        assertTrue(plan.baseline().runMinutes() > 120, detail);
        assertEquals(0, plan.smart().minutesBelowFloor(), detail);
        assertTrue(plan.smart().peakKwh() < plan.baseline().peakKwh(), detail);
        assertTrue(plan.savingRatio() > 0.05, detail);
        System.out.println("[高耗氧场景] 节省比例=" + plan.savingRatio() + " " + detail);
    }

    @Test
    void 起点已低于安全底线时立即开机() {
        AeratorScheduler.Plan plan = plan(2.0);
        assertTrue(plan.slots().get(0).smartOn());
        assertTrue(plan.slots().get(0).baselineOn());
    }

    @Test
    void 每分钟一个时间片() {
        AeratorScheduler.Plan plan = plan(5.0);
        assertEquals(24 * 60, plan.slots().size());
        assertEquals(MIDNIGHT.plusMinutes(90), plan.slots().get(90).time());
    }

    @Test
    void 电价必须覆盖24小时() {
        assertThrows(IllegalArgumentException.class, () -> AeratorScheduler.plan(
                5, false, MIDNIGHT, 60, 1, SIM, STRATEGY, 1.5, new double[23], new String[23]));
    }

    @Test
    void 回测在模型与数据同源时误差接近零且优于朴素预测() {
        List<DoPoint> history = new ArrayList<>();
        double value = 6.5;
        boolean on = false;
        LocalDateTime t = MIDNIGHT;
        for (int i = 0; i < 6 * 60; i++) {
            if (value < 4.0) on = true;
            if (value > 6.0) on = false;
            history.add(new DoPoint(i, value, 25, on, 7.5, 0.3, t));
            value = AeratorScheduler.step(value, t, on, 1, SIM);
            t = t.plusMinutes(1);
        }
        PredictionEvaluator.Report report = PredictionEvaluator.evaluate(
                history, SIM, 1, new int[]{15, 60}, 5, 15);
        PredictionEvaluator.HorizonScore h60 = report.scores().get(1);
        assertTrue(h60.samples() > 0);
        assertTrue(h60.mae() < 0.05, "mae=" + h60.mae());
        assertTrue(h60.persistenceMae() > h60.mae());
        assertEquals(report.scores().get(0).samples(), report.series().size());
    }

    @Test
    void 回测跳过缺少时间的采样点() {
        List<DoPoint> history = List.of(new DoPoint(0, 6, 25, false));
        PredictionEvaluator.Report report = PredictionEvaluator.evaluate(
                history, SIM, 1, new int[]{15}, 5, 15);
        assertEquals(0, report.scores().get(0).samples());
    }

    @Test
    void 任意负荷下电价感知方案都不劣于固定阈值() {
        String[] t = types();
        for (double consume : new double[]{0.05, 0.1, 0.2, 0.35, 0.5}) {
            for (double startDo : new double[]{4.0, 6.0, 9.0}) {
                SimParams sim = new SimParams("diurnal", 28.0, 2.0, 3.0, 12.0, 0.6, consume, 1.2);
                AeratorScheduler.Plan plan = AeratorScheduler.plan(
                        startDo, false, MIDNIGHT, 24 * 60, 1, sim, STRATEGY, 1.5, prices(t), t);
                String detail = "consume=" + consume + " startDo=" + startDo + " smart=" + plan.smart();
                assertTrue(plan.savingRatio() >= 0, detail);
                if (plan.fallback()) {
                    assertEquals(plan.baseline(), plan.smart(), detail);
                }
            }
        }
    }

    @Test
    void 调度保留所有档位候选并且最终档位不超过设备能力() {
        String[] t = types();
        AeratorScheduler.Plan plan = AeratorScheduler.plan(
                5.0, false, MIDNIGHT, 180, 3, SIM, STRATEGY, 4.5, prices(t), t);

        assertEquals(3, plan.candidates().size());
        assertEquals(List.of(1, 2, 3), plan.candidates().stream()
                .map(AeratorScheduler.Candidate::gear).toList());
        assertTrue(plan.selectedGear() >= 1 && plan.selectedGear() <= 3);
        assertEquals(plan.slots().size(), 180);
    }

    @Test
    void 候选范围独立于基线档位并选择满足余量线的最低成本档位() {
        String[] t = types();
        AeratorScheduler.Plan plan = AeratorScheduler.plan(
                3.0, false, MIDNIGHT, 180, 1, 4, SIM, STRATEGY, 2.0, prices(t), t);

        assertEquals(List.of(1, 2, 3, 4), plan.candidates().stream()
                .map(AeratorScheduler.Candidate::gear).toList());
        assertEquals(plan.baseline().energyKwh(), Math.round(plan.baseline().runMinutes() / 60.0 * 2.0 * 1000.0) / 1000.0);
        assertTrue(plan.feasible());
        assertTrue(plan.smart().minDo() >= plan.guardLine());
    }

    @Test
    void 所有档位都无法守住安全线时明确返回不可行而非伪装成安全方案() {
        SimParams impossible = new SimParams("fixed", 35.0, 0.0, 3.0, 12.0,
                0.0, 10.0, 0.01);
        String[] t = types();
        AeratorScheduler.Plan plan = AeratorScheduler.plan(
                3.0, false, MIDNIGHT, 120, 2, impossible, STRATEGY, 3.0, prices(t), t);

        assertFalse(plan.feasible());
        assertEquals("NO_FEASIBLE_PLAN", plan.decision());
        assertEquals(2, plan.candidates().size());
        assertTrue(plan.smart().minutesBelowFloor() > 0);
        assertEquals(0, plan.savingRatio());
    }
}
