package com.example.fished.sim;

/**
 * 氨氮辅助检测规则。
 *
 * <p>氨氮不参与增氧决策（避免因氨氮误开机），只用于展示、告警与换水建议。
 * 0.6 mg/L 作为养殖水体常见的安全上界，超过后提示"减料 + 换水"。</p>
 */
public final class AmmoniaGuard {

    /** 适宜上界：超过即视为偏高 */
    public static final double SAFE_MAX = 0.6;
    /** 回差：降到 0.52 以下才认为恢复，避免临界抖动反复告警 */
    public static final double HYSTERESIS = 0.08;

    private AmmoniaGuard() {
    }

    public static boolean isHigh(double ammonia) {
        return ammonia > SAFE_MAX;
    }

    public static boolean recovered(double ammonia) {
        return ammonia <= SAFE_MAX - HYSTERESIS;
    }
}
