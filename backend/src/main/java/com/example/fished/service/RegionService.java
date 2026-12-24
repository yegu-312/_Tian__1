package com.example.fished.service;

import com.example.fished.common.BusinessException;
import com.example.fished.mapper.RegionMapper;
import com.example.fished.mapper.RegionMapper.Row;
import com.example.fished.sim.*;
import com.example.fished.vo.RegionOverviewVO;
import com.example.fished.vo.RegionOverviewVO.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.time.Duration;
import java.util.*;

@Service
@RequiredArgsConstructor
public class RegionService {
    private final RegionMapper mapper;
    private final PondManager manager;

    public RegionOverviewVO overview(String city, String county, Long pondId) {
        if (county != null && city == null) throw new BusinessException("请选择所属城市");
        var rows = mapper.rows(city, county);
        var available = new HashSet<>(manager.pondIds());
        var total = new Accumulator();
        Map<String, Accumulator> groups = new LinkedHashMap<>();
        Map<LocalDateTime, DoubleSummaryStatistics> buckets = new TreeMap<>();
        List<Option> options = new ArrayList<>();
        var now = LocalDateTime.now();
        Long first = null;
        for (Row row : rows) {
            var engine = row.approved()==1 && available.contains(row.id()) ? manager.requireEngine(row.id()) : null;
            var snapshot = engine == null ? null : engine.getSnapshot();
            total.add(row, snapshot);
            String key = city == null ? row.addressCity() : row.addressCounty();
            if (county == null && key != null) groups.computeIfAbsent(key, k -> new Accumulator()).add(row, snapshot);
            if (engine == null) continue;
            if (first == null) first = row.id();
            if (county != null) options.add(new Option(row.id(), row.pondName()));
            if (pondId != null && row.id() != pondId) continue;
            // 每塘每个时间桶只计一次，避免分钟级比赛塘在区域均值中占比过大。
            Map<LocalDateTime, Double> latest = new HashMap<>();
            for (var point : engine.getHistory(pondId == null ? 2000 : 120)) {
                var time = SimAssembler.absoluteTime(snapshot, point);
                var end = pondId == null ? intervalEnd(time, now) : time;
                if (end != null) latest.put(end, point.doValue());
            }
            latest.forEach((time, value) -> buckets.computeIfAbsent(time, k -> new DoubleSummaryStatistics()).accept(value));
        }
        if (pondId != null && options.stream().noneMatch(o -> o.pondId()==pondId)) throw new BusinessException("请选择本县区已接入塘口");
        Map<String, Stats> children = new LinkedHashMap<>();
        groups.forEach((name, acc) -> children.put(name, acc.stats()));
        var trend = buckets.entrySet().stream().map(e -> new Trend(e.getKey(),e.getValue().getAverage(),(int)e.getValue().getCount())).toList();
        return new RegionOverviewVO(total.stats(), children, trend, options, first, now);
    }

    // 普通示范塘两小时一采。以查询时刻为右端点，不让整点切分产生两个残缺时段。
    static LocalDateTime intervalEnd(LocalDateTime sample, LocalDateTime now) {
        if (sample.isAfter(now) || !sample.isAfter(now.minusHours(24))) return null;
        long intervals = Duration.between(sample, now).toHours() / 2;
        return now.minusHours(intervals * 2);
    }

    static class Accumulator {
        int approved, create, dispose, urgent, warn, info, running, reporting;
        double area, oxygen;
        void add(Row row, PondSnapshot live) {
            approved += row.approved();
            area += row.areaMu() * row.approved();
            create += row.creates();
            dispose += row.disposes();
            urgent += row.urgent();
            warn += row.warn();
            info += row.info();
            if (live == null) return;
            reporting++;
            oxygen += live.currentDo();
            if (live.aeratorOn()) running++;
        }
        Stats stats() {
            return new Stats(approved,create,dispose,urgent,warn,info,area,running,reporting,reporting==0?null:oxygen/reporting);
        }
    }
}
