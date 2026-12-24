package com.example.fished.service.impl;

import com.example.fished.common.BusinessException;
import com.example.fished.entity.PondConfig;
import com.example.fished.service.ElectricityPriceService;
import com.example.fished.service.PondAccessService;
import com.example.fished.sim.AeratorScheduler;
import com.example.fished.sim.PondManager;
import com.example.fished.sim.PondSnapshot;
import com.example.fished.sim.PredictionEvaluator;
import com.example.fished.sim.SimAssembler;
import com.example.fished.sim.SimParams;
import com.example.fished.sim.SimulationEngine;
import com.example.fished.vo.ElectricityVO;
import com.example.fished.vo.SmartScheduleVO;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * 智能调度与预测评估：只读计算，不改变增氧机与仿真状态。
 * 电价、功率、档位的取法与 {@link ElectricityCostServiceImpl} 保持一致。
 */
@Service
public class SmartScheduleService {

    private static final int HORIZON_MINUTES = 24 * 60;
    private static final int SAMPLE_MINUTES = 5;
    private static final BigDecimal DEFAULT_POWER_KW = new BigDecimal("1.50");
    private static final int[] EVAL_HORIZONS = {15, 30, 60};
    private static final int EVAL_STRIDE = 5;
    private static final int SERIES_HORIZON = 30;

    private final PondManager pondManager;
    private final ElectricityPriceService electricityPriceService;
    private final PondAccessService pondAccessService;

    public SmartScheduleService(PondManager pondManager,
                                ElectricityPriceService electricityPriceService,
                                PondAccessService pondAccessService) {
        this.pondManager = pondManager;
        this.electricityPriceService = electricityPriceService;
        this.pondAccessService = pondAccessService;
    }

    /** 情景推演：夏季高温高密度，只作用于本次模拟，不改鱼塘配置与实时仿真 */
    public static final String SCENARIO_CURRENT = "current";
    public static final String SCENARIO_SUMMER = "summer";
    private static final double SUMMER_MIN_TEMPERATURE = 28.0;
    private static final double SUMMER_CONSUME_FACTOR = 1.5;
    /** 负荷敏感性：耗氧系数按这些倍数放大，观察调度收益随负荷的变化 */
    private static final double[] SENSITIVITY_FACTORS = {1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5};

    public SmartScheduleVO plan(Long pondId, String scenario) {
        if (!SCENARIO_CURRENT.equals(scenario) && !SCENARIO_SUMMER.equals(scenario)) {
            throw new BusinessException("未知的推演情景：" + scenario);
        }
        pondAccessService.requireVisible(pondId);
        PondConfig config = pondManager.requireConfig(pondId);
        SimulationEngine engine = pondManager.requireEngine(pondId);
        PondSnapshot snapshot = engine.getSnapshot();
        int gear = Math.max(1, snapshot.speed());
        BigDecimal rated = config.getAeratorPowerKw() != null && config.getAeratorPowerKw().signum() > 0
                ? config.getAeratorPowerKw() : DEFAULT_POWER_KW;
        double ratedPowerKw = rated.doubleValue();

        ElectricityVO priceConfig = electricityPriceService.getConfig(pondId);
        double[] prices = toArray(ElectricityCostServiceImpl.toHourlyPrices(priceConfig));
        String[] types = ElectricityCostServiceImpl.toHourlyTypes(priceConfig).toArray(String[]::new);

        SimParams base = SimAssembler.toSimParams(config);
        double factor = SCENARIO_CURRENT.equals(scenario) ? 1.0 : SUMMER_CONSUME_FACTOR;
        AeratorScheduler.Plan plan = AeratorScheduler.plan(snapshot.currentDo(), snapshot.aeratorOn(),
                snapshot.pondTime(), HORIZON_MINUTES, gear, AeratorScheduler.MAX_GEAR, simFor(base, scenario, factor),
                engine.getStrategyParams(), ratedPowerKw, prices, types);

        List<SmartScheduleVO.Sensitivity> sensitivity = new ArrayList<>(SENSITIVITY_FACTORS.length);
        for (double f : SENSITIVITY_FACTORS) {
            AeratorScheduler.Plan p = AeratorScheduler.plan(snapshot.currentDo(), snapshot.aeratorOn(),
                    snapshot.pondTime(), HORIZON_MINUTES, gear, AeratorScheduler.MAX_GEAR, simFor(base, scenario, f),
                    engine.getStrategyParams(), ratedPowerKw, prices, types);
            sensitivity.add(new SmartScheduleVO.Sensitivity(f, Math.round(p.savingRatio() * 10000) / 10000.0,
                    p.baseline().runMinutes(), p.smart().runMinutes(),
                    p.feasible(), p.fallback()));
        }

        List<AeratorScheduler.Slot> sampled = new ArrayList<>(HORIZON_MINUTES / SAMPLE_MINUTES + 1);
        for (int i = 0; i < plan.slots().size(); i += SAMPLE_MINUTES) sampled.add(plan.slots().get(i));

        return new SmartScheduleVO(pondId, config.getPondName(), scenario, factor, snapshot.pondTime(), HORIZON_MINUTES,
                SAMPLE_MINUTES, Math.round(ratedPowerKw * 100) / 100.0, gear, plan.safetyFloor(), plan.guardLine(),
                Math.round(plan.savingRatio() * 10000) / 10000.0, plan.fallback(), plan.feasible(), plan.decision(),
                plan.selectedGear(), plan.candidates(), plan.baseline(), plan.smart(), sampled, sensitivity);
    }

    public PredictionEvaluator.Report accuracy(Long pondId) {
        pondAccessService.requireVisible(pondId);
        PondConfig config = pondManager.requireConfig(pondId);
        SimulationEngine engine = pondManager.requireEngine(pondId);
        SimParams sim = SimAssembler.toSimParams(config);
        int gear = Math.max(1, engine.getSnapshot().speed());
        return PredictionEvaluator.evaluate(engine.getAllHistory(), sim, gear,
                EVAL_HORIZONS, EVAL_STRIDE, SERIES_HORIZON);
    }

    /** current 情景保留当前温度参数，summer 情景把基准水温设为至少 28℃ */
    private static SimParams simFor(SimParams base, String scenario, double consumeFactor) {
        double temperature = SCENARIO_CURRENT.equals(scenario)
                ? base.baseTemperature() : Math.max(base.baseTemperature(), SUMMER_MIN_TEMPERATURE);
        return new SimParams(base.temperatureMode(), temperature,
                base.dailyAmplitude(), base.doMin(), base.doMax(), base.produceCoefficient(),
                base.consumeCoefficient() * consumeFactor, base.aeratorRate());
    }

    private static double[] toArray(List<BigDecimal> prices) {
        double[] result = new double[prices.size()];
        for (int i = 0; i < prices.size(); i++) {
            BigDecimal price = prices.get(i);
            if (price == null) throw new BusinessException("电价未覆盖 " + i + " 点，请先在「电价管理」补全时段");
            result[i] = price.doubleValue();
        }
        return result;
    }
}
