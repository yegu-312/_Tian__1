package com.example.fished.controller;

import com.example.fished.common.Result;
import com.example.fished.entity.SysNotice;
import com.example.fished.service.PlatformService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 用户端可见的公告（已发布的最近几条） */
@RestController
@RequestMapping("/api/notices")
public class NoticeController {

    private final PlatformService platformService;

    public NoticeController(PlatformService platformService) {
        this.platformService = platformService;
    }

    @GetMapping("/active")
    public Result<List<SysNotice>> active() {
        return Result.success(platformService.listNotices(true));
    }
}
