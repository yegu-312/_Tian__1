package com.example.fished.controller;

import com.example.fished.common.RegionResolver;
import com.example.fished.common.Result;
import com.example.fished.entity.PondConfig;
import com.example.fished.mapper.PondConfigMapper;
import com.example.fished.service.WeatherService;
import com.example.fished.vo.WeatherVO;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 顶栏天气卡片。
 * 传 pondId 时按该塘口所在城市取天气（如鹰潭的塘显示鹰潭天气），
 * 不传则用默认城市。
 */
@RestController
@RequestMapping("/api/weather")
public class WeatherController {

    private final WeatherService weatherService;
    private final PondConfigMapper pondConfigMapper;

    public WeatherController(WeatherService weatherService, PondConfigMapper pondConfigMapper) {
        this.weatherService = weatherService;
        this.pondConfigMapper = pondConfigMapper;
    }

    @GetMapping
    public Result<WeatherVO> current(@RequestParam(required = false) Long pondId) {
        String city = null;
        if (pondId != null) {
            PondConfig pond = pondConfigMapper.selectById(pondId);
            if (pond != null) {
                // 优先用拆好的 address_city，老数据则从 address_region 里解析
                city = RegionResolver.resolveCity(pond.getAddressCity(), pond.getAddressRegion());
            }
        }
        return Result.success(weatherService.current(city));
    }
}
