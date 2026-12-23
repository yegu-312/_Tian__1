package com.example.fished.vo;

import com.example.fished.sim.AeratorScheduler;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 电价感知调度对比结果：同一鱼塘、同一起点，基线（固定阈值）与电价感知两种策略的 24 小时模拟。
 * slots 按 sampleMinutes 抽样返回，汇总指标按逐分钟模拟计算。
 */
public record SmartScheduleVO(
        Long pondId,
        String pondName,
        /** current = 当前鱼塘参数；summer = 夏季高温高密度情景推演（非实测） */
        String scenario,
        /** 本次模拟的耗氧放大倍数：current 为 1，summer 为 1.5 */
        double consumeFactor,
        LocalDateTime startTime,
        int horizonMinutes,
        int sampleMinutes,
        double powerKw,
        int gear,
        double safetyFloor,
        double guardLine,
        double savingRatio,
        /** 电价感知方案不占优时回退为基线方案，节省比例为 0 */
        boolean fallback,
        boolean feasible,
        String decision,
        int selectedGear,
        List<AeratorScheduler.Candidate> candidates,
        AeratorScheduler.Summary baseline,
        AeratorScheduler.Summary smart,
        List<AeratorScheduler.Slot> slots,
        /** 负荷敏感性：同一起点、同一电价下，耗氧放大不同倍数时的节省比例 */
        List<Sensitivity> sensitivity
) {
    public record Sensitivity(double consumeFactor, double savingRatio,
                              int baselineRunMinutes, int smartRunMinutes, boolean safe,
                              boolean fallback) {
    }
}
