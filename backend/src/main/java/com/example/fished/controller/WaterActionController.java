package com.example.fished.controller;

import com.example.fished.common.Result;
import com.example.fished.dto.WaterExchangeDTO;
import com.example.fished.service.WaterActionService;
import com.example.fished.vo.WaterActionVO;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 换水处置：pH 偏碱或氨氮偏高时的人工动作。
 * 只做换水，不做加药（加药涉及用药合规与硬件投加，不在本项目范围）。
 */
@RestController
@RequestMapping("/api/pond")
public class WaterActionController {

    private final WaterActionService waterActionService;

    public WaterActionController(WaterActionService waterActionService) {
        this.waterActionService = waterActionService;
    }

    /** 只算不改：前端点了比例后先看"预计换后"再决定是否确认 */
    @PostMapping("/{pondId}/water-exchange/preview")
    public Result<WaterActionVO> preview(@PathVariable Long pondId,
                                         @Valid @RequestBody WaterExchangeDTO dto) {
        return Result.success(waterActionService.preview(pondId, dto.getPercent()));
    }

    @PostMapping("/{pondId}/water-exchange")
    public Result<WaterActionVO> exchange(@PathVariable Long pondId,
                                          @Valid @RequestBody WaterExchangeDTO dto) {
        return Result.success(waterActionService.exchange(pondId, dto.getPercent()));
    }
}
