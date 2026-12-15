package com.example.fished.controller;

import com.example.fished.common.Result;
import com.example.fished.service.impl.SmartScheduleService;
import com.example.fished.sim.PredictionEvaluator;
import com.example.fished.vo.SmartScheduleVO;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 智能调度：电价感知调度对比与溶氧预测精度回测，均为只读接口 */
@RestController
@RequestMapping("/api/smart")
public class SmartScheduleController {

    private final SmartScheduleService smartScheduleService;

    public SmartScheduleController(SmartScheduleService smartScheduleService) {
        this.smartScheduleService = smartScheduleService;
    }

    @GetMapping("/schedule")
    public Result<SmartScheduleVO> schedule(@RequestParam Long pondId,
                                            @RequestParam(defaultValue = SmartScheduleService.SCENARIO_CURRENT) String scenario) {
        return Result.success(smartScheduleService.plan(pondId, scenario));
    }

    @GetMapping("/accuracy")
    public Result<PredictionEvaluator.Report> accuracy(@RequestParam Long pondId) {
        return Result.success(smartScheduleService.accuracy(pondId));
    }
}
