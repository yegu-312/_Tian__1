package com.example.fished.controller;

import com.example.fished.common.Result;
import com.example.fished.common.UserContext;
import com.example.fished.dto.PondApplyDTO;
import com.example.fished.dto.PondDeleteDTO;
import com.example.fished.dto.PondDisposeDTO;
import com.example.fished.service.PondApplyService;
import com.example.fished.vo.PondApplyVO;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 塘口审批接口。
 * 养殖户：提交建塘 / 弃置申请、查看自己的申请；
 * 管理员：分页查询、通过、驳回。
 */
@RestController
@RequestMapping("/api/pond-applies")
public class PondApplyController {

    private final PondApplyService applyService;

    public PondApplyController(PondApplyService applyService) {
        this.applyService = applyService;
    }

    /** 提交建塘申请（档案 + 参数一次性提交） */
    @PostMapping
    public Result<Map<String, Object>> create(@Valid @RequestBody PondApplyDTO dto) {
        Long pondId = applyService.applyCreate(dto, UserContext.username());
        return Result.success(Map.of("pondId", pondId));
    }

    /** 提交弃置申请 */
    @PostMapping("/dispose/{pondId}")
    public Result<Map<String, Object>> dispose(@PathVariable Long pondId,
                                               @Valid @RequestBody PondDisposeDTO dto) {
        Long applyId = applyService.applyDispose(pondId, dto.getReason(), UserContext.username());
        return Result.success(Map.of("applyId", applyId));
    }

    /** 提交删除申请（需管理员审批后真正删除） */
    @PostMapping("/delete/{pondId}")
    public Result<Map<String, Object>> delete(@PathVariable Long pondId,
                                              @Valid @RequestBody PondDeleteDTO dto) {
        Long applyId = applyService.applyDelete(pondId, dto.getReason(), dto.getIdCard(), UserContext.username());
        return Result.success(Map.of("applyId", applyId));
    }

    /** 某口塘最近一次申请（用户端显示驳回原因） */
    @GetMapping("/latest")
    public Result<PondApplyVO> latest(@RequestParam Long pondId) {
        return Result.success(applyService.latestOf(pondId));
    }

    /** 我提交过的申请 */
    @GetMapping("/mine")
    public Result<List<PondApplyVO>> mine() {
        return Result.success(applyService.myApplies());
    }

    /** 管理端：分页查询审批单 */
    @GetMapping("/page")
    public Result<com.example.fished.common.PageResult<PondApplyVO>> page(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String applyType,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String county,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {
        return Result.success(applyService.pageQuery(status, applyType, keyword, city, county, page, size));
    }

    /** 管理端：待审数量 */
    @GetMapping("/pending-count")
    public Result<Map<String, Object>> pendingCount() {
        return Result.success(Map.of("count", applyService.pendingCount()));
    }

    @PostMapping("/{id}/approve")
    public Result<Void> approve(@PathVariable Long id) {
        applyService.approve(id, UserContext.username());
        return Result.success();
    }

    @PostMapping("/{id}/reject")
    public Result<Void> reject(@PathVariable Long id, @RequestBody Map<String, String> body) {
        applyService.reject(id, body == null ? null : body.get("note"), UserContext.username());
        return Result.success();
    }
}
