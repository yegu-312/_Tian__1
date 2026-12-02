package com.example.fished.service;

import com.example.fished.common.BusinessException;
import com.example.fished.common.UserContext;
import com.example.fished.common.enums.OperationActionEnum;
import com.example.fished.common.enums.OperationModuleEnum;
import com.example.fished.entity.PondConfig;
import com.example.fished.sim.PondManager;
import com.example.fished.sim.PondSnapshot;
import com.example.fished.sim.SimulationEngine;
import com.example.fished.vo.WaterActionVO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * 换水处置：溶氧、pH、氨氮三项一起稀释。
 *
 * <p>为什么只做换水不做加药：换水是散户唯一"一次动作改善多项指标"的手段，
 * 成本低、见效快、不需要额外硬件，也不涉及用药合规问题。</p>
 */
@Service
@Slf4j
public class WaterActionService {

    private final PondAccessService accessService;
    private final PondManager pondManager;
    private final OperationLogService operationLogService;

    public WaterActionService(PondAccessService accessService,
                              PondManager pondManager,
                              OperationLogService operationLogService) {
        this.accessService = accessService;
        this.pondManager = pondManager;
        this.operationLogService = operationLogService;
    }

    /**
     * 按比例换水。percent 取值范围 5%~50%，由 DTO 校验兜底。
     */
    public WaterActionVO exchange(Long pondId, double percent) {
        PondConfig config = accessService.requireVisible(pondId);
        if (!"active".equals(config.getLifecycle())) {
            throw new BusinessException("只有正常在养的塘口才能换水");
        }
        SimulationEngine engine = pondManager.requireEngine(pondId);
        SimulationEngine.WaterActionResult result = engine.exchangeWater(percent / 100.0);

        operationLogService.record(OperationModuleEnum.WATER,
                OperationActionEnum.EXCHANGE_WATER,
                String.format("塘口#%d 换水 %.0f%%（pH %.2f→%.2f，氨氮 %.3f→%.3f）",
                        pondId, percent,
                        result.before().ph(), result.after().ph(),
                        result.before().ammonia(), result.after().ammonia()),
                UserContext.username());

        log.info("[鱼塘#{}][换水] {}% → pH {}→{}, 氨氮 {}→{}", pondId, percent,
                round2(result.before().ph()), round2(result.after().ph()),
                round3(result.before().ammonia()), round3(result.after().ammonia()));

        return new WaterActionVO(pondId, percent,
                toMetrics(result.before()), toMetrics(result.after()));
    }

    /** 预览：只算不改，前端据此显示"预计换后"再让用户确认 */
    public WaterActionVO preview(Long pondId, double percent) {
        PondConfig config = accessService.requireVisible(pondId);
        if (!"active".equals(config.getLifecycle())) {
            throw new BusinessException("只有正常在养的塘口才能换水");
        }
        SimulationEngine engine = pondManager.requireEngine(pondId);
        SimulationEngine.WaterActionResult result = engine.previewExchange(percent / 100.0);
        return new WaterActionVO(pondId, percent,
                toMetrics(result.before()), toMetrics(result.after()));
    }

    private WaterActionVO.Metrics toMetrics(PondSnapshot snapshot) {
        return new WaterActionVO.Metrics(
                round2(snapshot.currentDo()),
                round2(snapshot.ph()),
                round3(snapshot.ammonia()),
                round2(snapshot.temperature()));
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static double round3(double value) {
        return Math.round(value * 1000.0) / 1000.0;
    }
}
