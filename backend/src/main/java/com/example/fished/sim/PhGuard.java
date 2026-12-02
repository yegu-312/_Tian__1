package com.example.fished.sim;

/**
 * pH 辅助判断：只用于展示和告警提示，不参与增氧机自动决策。
 * 6.5-8.5 为常见养殖水体的适宜区间。
 */
public final class PhGuard {

    public static final double COMFORT_MIN = 6.5;
    public static final double COMFORT_MAX = 8.5;
    /** 回差：回到区间内 0.1 才认为恢复，避免临界值反复告警 */
    public static final double HYSTERESIS = 0.1;

    private PhGuard() {
    }

    /** 返回 low / optimal / high。 */
    public static String code(double ph) {
        if (ph < COMFORT_MIN) {
            return "low";
        }
        if (ph > COMFORT_MAX) {
            return "high";
        }
        return "optimal";
    }

    public static String status(double ph) {
        return switch (code(ph)) {
            case "low" -> "偏酸";
            case "high" -> "偏碱";
            default -> "适宜";
        };
    }

    public static boolean isHigh(double ph) {
        return ph > COMFORT_MAX;
    }

    public static boolean isLow(double ph) {
        return ph < COMFORT_MIN;
    }

    public static boolean highRecovered(double ph) {
        return ph <= COMFORT_MAX - HYSTERESIS;
    }

    public static boolean lowRecovered(double ph) {
        return ph >= COMFORT_MIN + HYSTERESIS;
    }
}

