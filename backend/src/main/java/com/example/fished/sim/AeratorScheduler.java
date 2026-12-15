package com.example.fished.sim;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * 电价感知的增氧调度（滚动前瞻，思路同 MPC）。
 * <p>
 * 用与仿真引擎同一套物理模型，在未来一段时间内分别模拟两种策略：
 * <ul>
 *   <li>基线：固定阈值滞回（低于开机阈值开、高于关机阈值关），即当前系统的自动模式；</li>
 *   <li>电价感知：每分钟前瞻 {@value #LOOKAHEAD_MINUTES} 分钟，在「溶氧不低于安全底线 + 余量」的硬约束下，
 *       谷电时段提前充氧、峰电时段尽量停机，平电时段沿用阈值并带前瞻保护。</li>
 * </ul>
 * 纯计算，不依赖 Spring 与数据库，不改变任何运行状态。
 */
public final class AeratorScheduler {

    /** 前瞻窗口：判断「现在停机会不会在未来跌破安全线」 */
    static final int LOOKAHEAD_MINUTES = 60;
    /** 安全余量：电价感知策略的硬约束 = 安全底线 + 余量 */
    static final double SAFETY_MARGIN = 0.5;
    /** 峰电时段开机后，升到「安全线 + 该值」即可停机 */
    static final double PEAK_RELEASE = 0.8;
    /** 每分钟溶氧增量低于该值视为增氧已接近平衡，继续开机收益很小 */
    static final double MIN_GAIN_PER_MINUTE = 0.003;
    /** 最短启停间隔，避免增氧机频繁开关 */
    static final int MIN_DWELL_MINUTES = 20;

    public static final String PEAK = "peak";
    public static final String VALLEY = "valley";

    private AeratorScheduler() {
    }

    public record Slot(LocalDateTime time, String priceType, double price,
                       double baselineDo, boolean baselineOn,
                       double smartDo, boolean smartOn) {
    }

    public record Summary(double energyKwh, double cost, int runMinutes,
                          double minDo, int minutesBelowFloor, int switches,
                          double peakKwh, double valleyKwh) {
    }

    /** fallback：电价感知方案不占优，已回退为基线方案 */
    public record Plan(List<Slot> slots, Summary baseline, Summary smart, double safetyFloor, double guardLine,
                       boolean fallback) {

        /** 电价感知相对基线节省的电费比例，基线电费为 0 时返回 0 */
        public double savingRatio() {
            return baseline.cost() <= 0 ? 0 : (baseline.cost() - smart.cost()) / baseline.cost();
        }
    }

    /**
     * @param hourlyPrices 长度 24 的每小时电价（元/kWh）
     * @param hourlyTypes  长度 24 的每小时时段类型（peak / flat / valley）
     * @param powerKw      实际功率（额定功率 × 档位）
     */
    public static Plan plan(double startDo, boolean startOn, LocalDateTime start, int horizonMinutes,
                            int gear, SimParams sim, StrategyParams strategy, double powerKw,
                            double[] hourlyPrices, String[] hourlyTypes) {
        if (hourlyPrices.length != 24 || hourlyTypes.length != 24) {
            throw new IllegalArgumentException("电价必须覆盖 24 小时");
        }
        if (horizonMinutes <= 0) {
            throw new IllegalArgumentException("调度时长必须为正");
        }
        double guard = strategy.safetyFloor() + SAFETY_MARGIN;
        Runner baseline = new Runner(startDo, startOn);
        Runner smart = new Runner(startDo, startOn);
        List<Slot> slots = new ArrayList<>(horizonMinutes);
        double kwhPerMinute = powerKw / 60.0;

        LocalDateTime t = start;
        for (int i = 0; i < horizonMinutes; i++) {
            int hour = t.getHour();
            String type = hourlyTypes[hour];
            double price = hourlyPrices[hour];

            baseline.decide(baselineWants(baseline, strategy), baseline.doValue < strategy.safetyFloor());
            smart.decide(smartWants(smart, t, type, gear, sim, strategy, guard), smart.doValue < guard);

            slots.add(new Slot(t, type, price, round2(baseline.doValue), baseline.on,
                    round2(smart.doValue), smart.on));

            baseline.advance(t, gear, sim, strategy, kwhPerMinute, price, type);
            smart.advance(t, gear, sim, strategy, kwhPerMinute, price, type);
            t = t.plusMinutes(1);
        }
        Summary base = baseline.summary();
        Summary smartSummary = smart.summary();
        // 方案择优：两套方案都已完整模拟，电价感知方案更贵且安全性不占优时直接采用基线，保证不劣于固定阈值
        boolean fallback = smartSummary.cost() > base.cost()
                && smartSummary.minutesBelowFloor() >= base.minutesBelowFloor();
        if (fallback) {
            slots.replaceAll(s -> new Slot(s.time(), s.priceType(), s.price(), s.baselineDo(), s.baselineOn(),
                    s.baselineDo(), s.baselineOn()));
            smartSummary = base;
        }
        return new Plan(slots, base, smartSummary, strategy.safetyFloor(), guard, fallback);
    }

    /** 当前系统的自动模式：滞回控制 */
    private static boolean baselineWants(Runner r, StrategyParams s) {
        if (r.doValue < s.safetyFloor()) return true;
        if (!r.on && r.doValue < s.onThreshold()) return true;
        if (r.on && r.doValue > s.offThreshold()) return false;
        return r.on;
    }

    private static boolean smartWants(Runner r, LocalDateTime t, String type, int gear,
                                      SimParams sim, StrategyParams s, double guard) {
        // 硬约束优先：已经贴近安全线，或停机前瞻会跌破安全线，必须开机
        if (r.doValue < guard) return true;
        boolean offIsUnsafe = minAhead(r.doValue, t, false, gear, sim) < guard;
        if (offIsUnsafe) return true;

        // 增氧已接近平衡（每分钟几乎升不动），继续开只是白耗电
        boolean stalled = r.on && step(r.doValue, t, true, gear, sim) - r.doValue < MIN_GAIN_PER_MINUTE;

        if (PEAK.equals(type)) {
            // 峰电：只在硬约束触发时开，升到安全线以上留足余量就停
            return r.on && r.doValue < guard + PEAK_RELEASE && !stalled;
        }
        if (VALLEY.equals(type)) {
            // 谷电：前瞻到「不开就会跌破开机阈值」才提前开，用便宜电把溶氧补到关机阈值
            if (r.on) return r.doValue < s.offThreshold() && !stalled;
            return minAhead(r.doValue, t, false, gear, sim) < s.onThreshold();
        }
        // 平电：沿用滞回阈值
        if (!r.on && r.doValue < s.onThreshold()) return true;
        if (r.on && (r.doValue > s.offThreshold() || stalled)) return false;
        return r.on;
    }

    /** 保持某开关状态前瞻若干分钟，返回期间最低溶氧（不含噪声） */
    static double minAhead(double doValue, LocalDateTime from, boolean on, int gear, SimParams sim) {
        double value = doValue;
        double min = value;
        LocalDateTime t = from;
        for (int i = 0; i < LOOKAHEAD_MINUTES; i++) {
            value = step(value, t, on, gear, sim);
            min = Math.min(min, value);
            t = t.plusMinutes(1);
        }
        return min;
    }

    static double step(double doValue, LocalDateTime t, boolean on, int gear, SimParams sim) {
        return Physics.nextDo(doValue, Physics.waterTemperature(t, sim), Physics.daylightFactor(t),
                on, gear, sim, 1 / 60.0, 0.0);
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    /** 单条策略的模拟状态与累计指标 */
    private static final class Runner {
        double doValue;
        boolean on;
        int dwell = MIN_DWELL_MINUTES;
        double kwh;
        double cost;
        double peakKwh;
        double valleyKwh;
        int runMinutes;
        int belowFloor;
        int switches;
        double minDo;

        Runner(double startDo, boolean startOn) {
            this.doValue = startDo;
            this.on = startOn;
            this.minDo = startDo;
        }

        /** 最短启停间隔内不切换；force 表示触及安全约束，无视间隔立即开机 */
        void decide(boolean wanted, boolean force) {
            if (wanted == on) return;
            if (dwell < MIN_DWELL_MINUTES && !(wanted && force)) return;
            on = wanted;
            dwell = 0;
            switches++;
        }

        void advance(LocalDateTime t, int gear, SimParams sim, StrategyParams s,
                     double kwhPerMinute, double price, String type) {
            if (on) {
                kwh += kwhPerMinute;
                cost += kwhPerMinute * price;
                runMinutes++;
                if (PEAK.equals(type)) peakKwh += kwhPerMinute;
                if (VALLEY.equals(type)) valleyKwh += kwhPerMinute;
            }
            doValue = step(doValue, t, on, gear, sim);
            minDo = Math.min(minDo, doValue);
            if (doValue < s.safetyFloor()) belowFloor++;
            dwell++;
        }

        Summary summary() {
            return new Summary(round3(kwh), round3(cost), runMinutes, round2(minDo), belowFloor, switches,
                    round3(peakKwh), round3(valleyKwh));
        }

        private static double round3(double value) {
            return Math.round(value * 1000.0) / 1000.0;
        }
    }
}
