package com.example.fished.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.example.fished.common.BusinessException;
import com.example.fished.common.enums.ElectricityPeriodEnum;
import com.example.fished.common.enums.OperationActionEnum;
import com.example.fished.common.enums.OperationModuleEnum;
import com.example.fished.dto.ElectricityPeriodDTO;
import com.example.fished.dto.ElectricityUpdateDTO;
import com.example.fished.entity.ElectricityPrice;
import com.example.fished.entity.ElectricitySettingVersion;
import com.example.fished.mapper.ElectricityPriceMapper;
import com.example.fished.mapper.ElectricitySettingVersionMapper;
import com.example.fished.service.ElectricityPriceService;
import com.example.fished.service.OperationLogService;
import com.example.fished.service.PondAccessService;
import com.example.fished.sim.ElectricityRate;
import com.example.fished.sim.PondManager;
import com.example.fished.sim.PondSnapshot;
import com.example.fished.vo.ElectricityVO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Slf4j
public class ElectricityPriceServiceImpl extends ServiceImpl<ElectricityPriceMapper, ElectricityPrice>
        implements ElectricityPriceService {
    private static final BigDecimal DEFAULT_POWER_KW = new BigDecimal("1.50");
    private final PondManager pondManager;
    private final PondAccessService pondAccessService;
    private final OperationLogService operationLogService;
    private final ElectricitySettingVersionMapper versionMapper;

    public ElectricityPriceServiceImpl(PondManager pondManager, PondAccessService pondAccessService,
                                       OperationLogService operationLogService,
                                       ElectricitySettingVersionMapper versionMapper) {
        this.pondManager = pondManager;
        this.pondAccessService = pondAccessService;
        this.operationLogService = operationLogService;
        this.versionMapper = versionMapper;
    }

    @Override
    public ElectricityVO getConfig(Long pondId) {
        Long target = resolvePondId(pondId);
        return buildVO(target, loadPeriods(target), pondTime(target));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public ElectricityVO updateConfig(Long pondId, ElectricityUpdateDTO dto, String operator) {
        Long target = resolvePondId(pondId);
        pondAccessService.requireOwner(target);
        ElectricityUpdateDTO.checkWholeDay(dto.getPeriods());
        LocalDateTime effectiveAt = pondTime(target);
        ensureVersionTime(target, effectiveAt);
        List<ElectricityPrice> old = loadPeriods(target);
        ensureBaseline(target, effectiveAt, currentPower(target), currentGear(target), old);
        remove(new LambdaQueryWrapper<ElectricityPrice>().eq(ElectricityPrice::getPondId, target));
        List<ElectricityPrice> rows = dto.getPeriods().stream().map(p -> toEntity(target, p)).toList();
        saveBatch(rows);
        appendVersion(target, effectiveAt, currentPower(target), currentGear(target), rows, false);
        operationLogService.record(OperationModuleEnum.PRICE, OperationActionEnum.UPDATE,
                "鱼塘#" + target + " " + old.size() + " 段 → " + rows.size() + " 段：" + describe(rows), operator);
        return buildVO(target, rows, effectiveAt);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void recordPowerChange(Long pondId, BigDecimal oldPowerKw,
                                  BigDecimal newPowerKw, String operator) {
        Long target = pondAccessService.requireVisible(pondId).getId();
        LocalDateTime effectiveAt = pondTime(target);
        ensureVersionTime(target, effectiveAt);
        BigDecimal power = positivePower(newPowerKw);
        ensureBaseline(target, effectiveAt, positivePower(oldPowerKw), currentGear(target), loadPeriods(target));
        appendVersion(target, effectiveAt, power, currentGear(target), loadPeriods(target), false);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void recordGearChange(Long pondId, int oldGear, int newGear, String operator) {
        Long target = pondAccessService.requireVisible(pondId).getId();
        LocalDateTime effectiveAt = pondTime(target);
        ensureVersionTime(target, effectiveAt);
        ensureBaseline(target, effectiveAt, currentPower(target), oldGear, loadPeriods(target));
        appendVersion(target, effectiveAt, currentPower(target), newGear, loadPeriods(target), false);
    }

    @Override
    public void assertChangeAllowed(Long pondId) {
        Long target = pondAccessService.requireVisible(pondId).getId();
        ensureVersionTime(target, pondTime(target));
    }

    @Override
    public List<ElectricityRate> rates(Long pondId, LocalDateTime from, LocalDateTime to,
                                       BigDecimal estimatedPowerKw, int estimatedGear) {
        Long target = resolvePondId(pondId);
        if (from == null || to == null || !from.isBefore(to)) return List.of();
        List<ElectricitySettingVersion> rows = versionMapper.selectList(new LambdaQueryWrapper<ElectricitySettingVersion>()
                        .eq(ElectricitySettingVersion::getPondId, target)
                        .orderByAsc(ElectricitySettingVersion::getEffectiveAt)
                        .orderByAsc(ElectricitySettingVersion::getId));
        List<ElectricityRate> result = new ArrayList<>();
        for (ElectricitySettingVersion row : rows) {
            if (row.getEffectiveAt().isBefore(to) && (row.getEffectiveAt().isAfter(from)
                    || row.getEffectiveAt().isEqual(from))) result.add(toRate(row));
        }
        ElectricitySettingVersion prior = rows.stream()
                .filter(row -> !row.getEffectiveAt().isAfter(from))
                .max(Comparator.comparing(ElectricitySettingVersion::getEffectiveAt)
                        .thenComparing(ElectricitySettingVersion::getId))
                .orElse(null);
        if (prior == null) {
            ElectricityRate estimate = estimatedRate(target, from, estimatedPowerKw, estimatedGear);
            result.add(0, estimate);
            if (rows.isEmpty()) {
                ElectricitySettingVersion baseline = toVersion(target, estimate.effectiveAt(),
                        estimate.powerKw(), estimate.gear(), loadPeriods(target), true);
                versionMapper.insert(baseline);
            }
        } else {
            result.add(0, toRate(prior));
        }
        return result.stream().filter(rate -> !rate.effectiveAt().isAfter(to))
                .collect(java.util.stream.Collectors.collectingAndThen(
                        java.util.stream.Collectors.toMap(ElectricityRate::effectiveAt, rate -> rate,
                                (left, right) -> right, java.util.TreeMap::new),
                        map -> List.copyOf(map.values())));
    }

    private ElectricityRate estimatedRate(Long pondId, LocalDateTime at, BigDecimal power, int gear) {
        return toRate(at, positivePower(power == null ? currentPower(pondId) : power),
                Math.max(1, gear), loadPeriods(pondId), true);
    }

    private ElectricityRate toRate(ElectricitySettingVersion row) {
        String[] parts = row.getPeriodsJson().split("\\|", -1);
        List<BigDecimal> prices = parsePrices(parts.length > 0 ? parts[0] : "");
        List<String> types = parts.length > 1 ? Arrays.stream(parts[1].split(",", -1)).toList() : List.of();
        return new ElectricityRate(row.getEffectiveAt(), row.getPowerKw(), row.getGear(), prices, types,
                row.isEstimated());
    }

    private ElectricityRate toRate(LocalDateTime at, BigDecimal power, int gear,
                                   List<ElectricityPrice> periods, boolean estimated) {
        return new ElectricityRate(at, power, gear, hourlyPrices(periods), hourlyTypes(periods), estimated);
    }

    private void appendVersion(Long pondId, LocalDateTime effectiveAt, BigDecimal power, int gear,
                               List<ElectricityPrice> periods, boolean estimated) {
        versionMapper.insert(toVersion(pondId, effectiveAt, power, gear, periods, estimated));
    }

    private ElectricitySettingVersion toVersion(Long pondId, LocalDateTime effectiveAt, BigDecimal power,
                                                 int gear, List<ElectricityPrice> periods, boolean estimated) {
        ElectricitySettingVersion row = new ElectricitySettingVersion();
        row.setPondId(pondId);
        row.setEffectiveAt(effectiveAt);
        row.setPowerKw(positivePower(power));
        row.setGear(Math.max(1, gear));
        row.setPeriodsJson(serialize(periods));
        row.setEstimated(estimated);
        return row;
    }

    private void ensureBaseline(Long pondId, LocalDateTime effectiveAt, BigDecimal power, int gear,
                                List<ElectricityPrice> periods) {
        Long count = versionMapper.selectCount(new LambdaQueryWrapper<ElectricitySettingVersion>()
                .eq(ElectricitySettingVersion::getPondId, pondId));
        if (count != null && count > 0) return;
        versionMapper.insert(toVersion(pondId, effectiveAt.minusNanos(1), power, gear, periods, true));
    }

    private void ensureVersionTime(Long pondId, LocalDateTime effectiveAt) {
        ElectricitySettingVersion latest = versionMapper.selectOne(
                new LambdaQueryWrapper<ElectricitySettingVersion>()
                        .eq(ElectricitySettingVersion::getPondId, pondId)
                        .orderByDesc(ElectricitySettingVersion::getEffectiveAt)
                        .orderByDesc(ElectricitySettingVersion::getId)
                        .last("LIMIT 1"));
        if (latest != null && effectiveAt.isBefore(latest.getEffectiveAt())) {
            throw new BusinessException("鱼塘时间早于最近计费版本，已拒绝修改以保护历史电费");
        }
    }

    private ElectricityVO buildVO(Long pondId, List<ElectricityPrice> rows, LocalDateTime pondTime) {
        List<ElectricityVO.Period> periods = rows.stream().sorted(Comparator.comparingInt(ElectricityPrice::getStartHour))
                .map(r -> new ElectricityVO.Period(r.getPeriodType(),
                        ElectricityPeriodEnum.getByCode(r.getPeriodType()).map(ElectricityPeriodEnum::getDesc)
                                .orElse(r.getPeriodType()), r.getStartHour(), r.getEndHour(), r.getPrice())).toList();
        BigDecimal[] hourly = new BigDecimal[24];
        for (ElectricityVO.Period p : periods) for (int h = p.startHour(); h < p.endHour(); h++) hourly[h] = p.price();
        int hour = pondTime.getHour();
        ElectricityVO.Period now = periods.stream().filter(p -> hour >= p.startHour() && hour < p.endHour()).findFirst().orElse(null);
        ElectricityVO vo = new ElectricityVO();
        vo.setPondId(pondId);
        vo.setPeriods(periods);
        vo.setHourlyPrices(Arrays.asList(hourly));
        vo.setCurrent(now == null ? null : new ElectricityVO.Current(now.periodType(), now.periodDesc(), now.price(), pondTime));
        return vo;
    }

    private List<ElectricityPrice> loadPeriods(Long pondId) {
        List<ElectricityPrice> rows = list(new LambdaQueryWrapper<ElectricityPrice>()
                .eq(ElectricityPrice::getPondId, pondId).orderByAsc(ElectricityPrice::getStartHour));
        return rows.isEmpty() ? defaults(pondId) : rows;
    }

    private Long resolvePondId(Long pondId) {
        if (pondId != null) return pondAccessService.requireVisible(pondId).getId();
        List<Long> visible = pondAccessService.visiblePondIds();
        List<Long> running = pondManager.pondIds();
        return visible.stream().filter(running::contains).findFirst()
                .orElseThrow(() -> new BusinessException("还没有可查看的鱼塘"));
    }

    private LocalDateTime pondTime(Long pondId) {
        try {
            PondSnapshot snapshot = pondManager.requireEngine(pondId).getSnapshot();
            return snapshot.pondTime();
        } catch (BusinessException e) {
            return LocalDateTime.now();
        }
    }

    private BigDecimal currentPower(Long pondId) {
        return positivePower(pondManager.requireConfig(pondId).getAeratorPowerKw());
    }

    private int currentGear(Long pondId) {
        return Math.max(1, pondManager.requireEngine(pondId).getSnapshot().speed());
    }

    private static BigDecimal positivePower(BigDecimal value) {
        return value != null && value.signum() > 0 ? value : DEFAULT_POWER_KW;
    }

    private static ElectricityPrice toEntity(Long pondId, ElectricityPeriodDTO p) {
        ElectricityPrice e = new ElectricityPrice();
        e.setPondId(pondId);
        e.setPeriodType(p.getPeriodType());
        e.setStartHour(p.getStartHour());
        e.setEndHour(p.getEndHour());
        e.setPrice(p.getPrice());
        return e;
    }

    private static String describe(List<ElectricityPrice> rows) {
        return rows.stream().sorted(Comparator.comparingInt(ElectricityPrice::getStartHour))
                .map(r -> String.format("%s%d-%d@%s",
                        ElectricityPeriodEnum.getByCode(r.getPeriodType()).map(ElectricityPeriodEnum::getDesc)
                                .orElse(r.getPeriodType()), r.getStartHour(), r.getEndHour(), r.getPrice()))
                .collect(Collectors.joining("，"));
    }

    private static List<ElectricityPrice> defaults(Long pondId) {
        return List.of(row(pondId, "valley", 0, 7, "0.30"), row(pondId, "flat", 7, 10, "0.70"),
                row(pondId, "peak", 10, 15, "1.10"), row(pondId, "flat", 15, 18, "0.70"),
                row(pondId, "peak", 18, 21, "1.10"), row(pondId, "flat", 21, 23, "0.70"),
                row(pondId, "valley", 23, 24, "0.30"));
    }

    private static ElectricityPrice row(Long pondId, String type, int start, int end, String price) {
        ElectricityPrice e = new ElectricityPrice();
        e.setPondId(pondId);
        e.setPeriodType(type);
        e.setStartHour(start);
        e.setEndHour(end);
        e.setPrice(new BigDecimal(price));
        return e;
    }

    private static List<BigDecimal> hourlyPrices(List<ElectricityPrice> periods) {
        BigDecimal[] result = new BigDecimal[24];
        for (ElectricityPrice p : periods)
            for (int h = p.getStartHour(); h < p.getEndHour(); h++) result[h] = p.getPrice();
        return Arrays.asList(result);
    }

    private static List<String> hourlyTypes(List<ElectricityPrice> periods) {
        String[] result = new String[24];
        Arrays.fill(result, "flat");
        for (ElectricityPrice p : periods)
            for (int h = p.getStartHour(); h < p.getEndHour(); h++) result[h] = p.getPeriodType();
        return Arrays.asList(result);
    }

    private static String serialize(List<ElectricityPrice> periods) {
        return hourlyPrices(periods).stream().map(v -> v == null ? "0" : v.toPlainString())
                .collect(Collectors.joining(",")) + "|" + String.join(",", hourlyTypes(periods));
    }

    private static List<BigDecimal> parsePrices(String text) {
        List<BigDecimal> result = new ArrayList<>(24);
        for (String value : text.split(",", -1))
            result.add(value.isBlank() ? BigDecimal.ZERO : new BigDecimal(value));
        while (result.size() < 24) result.add(BigDecimal.ZERO);
        return result;
    }
}
