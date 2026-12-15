package com.example.fished.sim;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 溶氧预测精度的滚动回测。
 * <p>
 * 在历史曲线上每隔 stride 分钟取一个起点，只用起点时刻的溶氧和「实际发生过的增氧机开关」，
 * 按物理模型逐分钟外推 h 分钟，与 h 分钟后的实测值对比，得到 MAE / RMSE / MAPE。
 * 同时给出朴素基线「溶氧保持不变」的 MAE，用来说明模型确实有预测能力。
 * 纯计算，不依赖 Spring 与数据库。
 */
public final class PredictionEvaluator {

    private PredictionEvaluator() {
    }

    public record HorizonScore(int horizonMinutes, int samples, double mae, double rmse,
                               double mape, double persistenceMae) {
    }

    public record Pair(LocalDateTime time, double actual, double predicted) {
    }

    public record Report(List<HorizonScore> scores, int seriesHorizon, List<Pair> series) {
    }

    public static Report evaluate(List<DoPoint> history, SimParams sim, int gear,
                                  int[] horizons, int stride, int seriesHorizon) {
        if (stride <= 0) throw new IllegalArgumentException("回测步长必须为正");
        List<DoPoint> points = history.stream().filter(p -> p.pondTime() != null).toList();
        Map<LocalDateTime, DoPoint> byMinute = new HashMap<>(points.size() * 2);
        for (DoPoint p : points) byMinute.put(minute(p.pondTime()), p);

        int maxHorizon = 0;
        for (int h : horizons) maxHorizon = Math.max(maxHorizon, h);

        Acc[] acc = new Acc[horizons.length];
        for (int k = 0; k < horizons.length; k++) acc[k] = new Acc();
        List<Pair> series = new ArrayList<>();

        for (int i = 0; i < points.size(); i += stride) {
            DoPoint origin = points.get(i);
            LocalDateTime t0 = minute(origin.pondTime());
            double value = origin.doValue();
            boolean on = origin.aeratorOn();
            LocalDateTime t = t0;
            for (int m = 1; m <= maxHorizon; m++) {
                value = AeratorScheduler.step(value, t, on, gear, sim);
                t = t.plusMinutes(1);
                DoPoint actual = byMinute.get(t);
                // 外推时使用实际发生的开关状态，评价的是模型本身而不是控制策略
                if (actual != null) on = actual.aeratorOn();
                for (int k = 0; k < horizons.length; k++) {
                    if (horizons[k] != m || actual == null) continue;
                    acc[k].add(actual.doValue(), value, origin.doValue());
                    if (m == seriesHorizon) series.add(new Pair(t, round2(actual.doValue()), round2(value)));
                }
            }
        }

        List<HorizonScore> scores = new ArrayList<>(horizons.length);
        for (int k = 0; k < horizons.length; k++) scores.add(acc[k].score(horizons[k]));
        return new Report(scores, seriesHorizon, series);
    }

    private static LocalDateTime minute(LocalDateTime time) {
        return time.truncatedTo(ChronoUnit.MINUTES);
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static double round3(double value) {
        return Math.round(value * 1000.0) / 1000.0;
    }

    private static final class Acc {
        int n;
        double abs;
        double sq;
        double pct;
        int pctN;
        double naive;

        void add(double actual, double predicted, double startValue) {
            double err = predicted - actual;
            n++;
            abs += Math.abs(err);
            sq += err * err;
            naive += Math.abs(startValue - actual);
            if (actual > 0.1) {
                pct += Math.abs(err) / actual;
                pctN++;
            }
        }

        HorizonScore score(int horizon) {
            if (n == 0) return new HorizonScore(horizon, 0, 0, 0, 0, 0);
            return new HorizonScore(horizon, n, round3(abs / n), round3(Math.sqrt(sq / n)),
                    pctN == 0 ? 0 : round3(pct / pctN * 100), round3(naive / n));
        }
    }
}
