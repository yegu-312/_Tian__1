package com.example.fished.vo;

import java.util.List;

/**
 * 天气信息：供顶栏天气卡片展示。
 * source = api 表示来自在线天气服务，local 表示在线取不到时用本地模型兜底。
 */
public record WeatherVO(
        String city,
        String text,
        String icon,
        double temperature,
        double feelsLike,
        int humidity,
        double windSpeed,
        String windDir,
        String source,
        String updatedAt,
        List<Day> daily
) {
    /** 单日预报 */
    public record Day(
            String date,
            String week,
            String text,
            String icon,
            double max,
            double min
    ) {
    }
}
