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
 * 同时报出两种历史回放口径。已知开关回放在推进中使用未来实际开关记录，主要评价物理模型拟合。
 * 开环回放只使用起点时已知开关与档位，并在整段预测中保持不变，作为不读取未来控制轨迹的对照。
 * 两者都属于历史回放，不等同于包含真实未来天气和控制策略的线上预测准确率。
 * 纯计算，不依赖 Spring 与数据库。
 */
public final class PredictionEvaluator {

    private PredictionEvaluator() {
    }

    public record HorizonScore(int horizonMinutes, int samples, double mae, double rmse,
                               double mape, double persistenceMae, double openLoopMae,
                               double openLoopRmse, double openLoopMape) {
    }

    public record Pair(LocalDateTime time, double actual, double predicted) {
    }

    public record Report(List<HorizonScore> scores, int seriesHorizon, List<Pair> series,
                         List<Pair> openLoopSeries,
                         String validationNote) {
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
        Acc[] openLoopAcc = new Acc[horizons.length];
        for (int k = 0; k < horizons.length; k++) {
            acc[k] = new Acc();
            openLoopAcc[k] = new Acc();
        }
        List<Pair> series = new ArrayList<>();
        List<Pair> openLoopSeries = new ArrayList<>();

        for (int i = 0; i < points.size(); i += stride) {
            DoPoint origin = points.get(i);
            LocalDateTime t0 = minute(origin.pondTime());
            double value = origin.doValue();
            double openLoopValue = origin.doValue();
            boolean observedAction = origin.aeratorOn();
            boolean fixedAction = origin.aeratorOn();
            LocalDateTime t = t0;
            for (int m = 1; m <= maxHorizon; m++) {
                value = AeratorScheduler.step(value, t, observedAction, gear, sim);
                openLoopValue = AeratorScheduler.step(openLoopValue, t, fixedAction, gear, sim);
                t = t.plusMinutes(1);
                DoPoint actual = byMinute.get(t);
                // 更新下一分钟已知轨迹回放动作。开环动作始终锁定起点状态。
                if (actual != null) observedAction = actual.aeratorOn();
                for (int k = 0; k < horizons.length; k++) {
                    if (horizons[k] != m || actual == null) continue;
                    acc[k].add(actual.doValue(), value, origin.doValue());
                    openLoopAcc[k].add(actual.doValue(), openLoopValue, origin.doValue());
                    if (m == seriesHorizon) {
                        series.add(new Pair(t, round2(actual.doValue()), round2(value)));
                        openLoopSeries.add(new Pair(t, round2(actual.doValue()), round2(openLoopValue)));
                    }
                }
            }
        }

        List<HorizonScore> scores = new ArrayList<>(horizons.length);
        for (int k = 0; k < horizons.length; k++) {
            scores.add(acc[k].score(horizons[k], openLoopAcc[k]));
        }
        return new Report(scores, seriesHorizon, series, openLoopSeries,
                "已知开关回放使用历史采样中之后记录的开关状态，档位按当前档位估算；开环回放保持起点开关状态与当前档位。两者均为项目仿真历史回放，未验证盲知未来天气及控制策略的线上预测准确率。");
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

        HorizonScore score(int horizon, Acc openLoop) {
            if (n == 0) return new HorizonScore(horizon, 0, 0, 0, 0, 0, 0, 0, 0);
            return new HorizonScore(horizon, n, round3(abs / n), round3(Math.sqrt(sq / n)),
                    pctN == 0 ? 0 : round3(pct / pctN * 100), round3(naive / n),
                    round3(openLoop.abs / openLoop.n), round3(Math.sqrt(openLoop.sq / openLoop.n)),
                    openLoop.pctN == 0 ? 0 : round3(openLoop.pct / openLoop.pctN * 100));
        }
    }
}
