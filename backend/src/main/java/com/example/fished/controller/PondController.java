package com.example.fished.controller;

import com.example.fished.common.Result;
import com.example.fished.common.UserContext;
import com.example.fished.service.PondAccessService;
import com.example.fished.common.enums.OperationActionEnum;
import com.example.fished.common.enums.OperationModuleEnum;
import com.example.fished.dto.PondCreateDTO;
import com.example.fished.service.OperationLogService;
import com.example.fished.sim.PondManager;
import com.example.fished.vo.PondVO;
import jakarta.validation.Valid;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** 鱼塘管理：查看全部鱼塘、新增鱼塘。 */
@RestController
@RequestMapping("/api/ponds")
public class PondController {

    private static final String DEFAULT_OPERATOR = "admin";

    private final PondManager pondManager;
    private final OperationLogService operationLogService;

    private final PondAccessService accessService;

    public PondController(PondManager pondManager, OperationLogService operationLogService,
                          PondAccessService accessService) {
        this.pondManager = pondManager;
        this.operationLogService = operationLogService;
        this.accessService = accessService;
    }

    @GetMapping
    public Result<List<PondVO>> list() {
        // 养殖户只看自己的塘口，管理员看全部
        List<PondVO> ponds = pondManager.listPonds().stream()
                .filter(vo -> UserContext.isAdmin()
                        || (vo.getOwnerId() != null && vo.getOwnerId().equals(UserContext.userId())))
                // 在养的排前面：前端默认取第一个塘口，弃置塘没有采集引擎会一直"正在连接"
                .sorted(java.util.Comparator.comparingInt(
                        vo -> "active".equals(vo.getLifecycle()) ? 0 : 1))
                .toList();
        return Result.success(ponds);
    }

    @PostMapping
    public Result<PondVO> create(@Valid @RequestBody PondCreateDTO dto,
                                 @RequestHeader(value = "X-Operator", required = false) String operator) {
        accessService.requireAdmin();
        PondVO created = pondManager.createPond(dto.getPondName());
        operationLogService.record(OperationModuleEnum.POND_CONFIG, OperationActionEnum.CREATE,
                "新增鱼塘 #" + created.getId() + "（" + created.getPondName() + "）",
                operatorOf(operator));
        return Result.success(created);
    }

    @DeleteMapping("/{pondId}")
    public Result<Void> delete(@PathVariable Long pondId,
                               @RequestHeader(value = "X-Operator", required = false) String operator) {
        // 删除鱼塘是高风险操作，仅管理员可执行；养殖户需走弃置申请
        accessService.requireAdmin();
        String name = pondManager.nameOf(pondId);
        pondManager.deletePond(pondId);
        operationLogService.record(OperationModuleEnum.POND_CONFIG, OperationActionEnum.DELETE,
                "删除鱼塘 #" + pondId + "（" + name + "）及其策略、设置、告警、采样与增氧日志",
                operatorOf(operator));
        return Result.success();
    }

    private static String operatorOf(String header) {
        return StringUtils.hasText(header) ? header : DEFAULT_OPERATOR;
    }
}
