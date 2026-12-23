package com.example.fished.controller;

import com.example.fished.common.Result;
import com.example.fished.service.PondAccessService;
import com.example.fished.service.RegionService;
import com.example.fished.vo.RegionOverviewVO;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/admin")
public class RegionController {
    private final RegionService regions;
    private final PondAccessService access;

    @GetMapping("/region-overview")
    public Result<RegionOverviewVO> overview(@RequestParam(required=false) String city,
                                              @RequestParam(required=false) String county,
                                              @RequestParam(required=false) Long pondId) {
        access.requireAdmin();
        return Result.success(regions.overview(city, county, pondId));
    }
}
