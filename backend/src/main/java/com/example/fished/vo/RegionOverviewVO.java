package com.example.fished.vo;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record RegionOverviewVO(Stats totals, Map<String, Stats> children, List<Trend> trend,
                               List<Option> options, Long weatherPondId, LocalDateTime asOf) {
    public record Stats(int approved, int pendingCreate, int pendingDispose, int urgent, int warn,
                        int info, double areaMu, int running, int reporting, Double avgDo) { }
    public record Trend(LocalDateTime time, double value, int count) { }
    public record Option(long pondId, String pondName) { }
}
