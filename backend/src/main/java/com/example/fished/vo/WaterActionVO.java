package com.example.fished.vo;

/**
 * 换水结果：返回换水前后的四项指标，前端可直接做"前后对比"。
 */
public record WaterActionVO(
        Long pondId,
        double percent,
        Metrics before,
        Metrics after
) {
    public record Metrics(
            double doValue,
            double ph,
            double ammonia,
            double temperature
    ) {
    }
}
