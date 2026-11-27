package com.example.fished.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.fished.common.BusinessException;
import com.example.fished.common.Result;
import com.example.fished.common.UserContext;
import com.example.fished.entity.Alert;
import com.example.fished.entity.OperationLog;
import com.example.fished.entity.PondConfig;
import com.example.fished.entity.SysNotice;
import com.example.fished.entity.SysUser;
import com.example.fished.mapper.AlertMapper;
import com.example.fished.mapper.OperationLogMapper;
import com.example.fished.mapper.PondConfigMapper;
import com.example.fished.mapper.SysUserMapper;
import com.example.fished.service.AlertService;
import com.example.fished.service.PlatformService;
import com.example.fished.service.PondAccessService;
import com.example.fished.service.PondApplyService;
import com.example.fished.sim.PondManager;
import com.example.fished.vo.AlertVO;
import com.example.fished.vo.OperationLogVO;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 管理端接口：全站概览、用户管理。
 * 所有接口都要求管理员身份。
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final PondAccessService accessService;
    private final PondConfigMapper pondConfigMapper;
    private final SysUserMapper sysUserMapper;
    private final PondApplyService applyService;
    private final PlatformService platformService;
    private final AlertService alertService;
    private final PondManager pondManager;
    private final AlertMapper alertMapper;
    private final OperationLogMapper operationLogMapper;

    public AdminController(PondAccessService accessService,
                           PondConfigMapper pondConfigMapper,
                           SysUserMapper sysUserMapper,
                           PondApplyService applyService,
                           PlatformService platformService,
                           AlertService alertService,
                           PondManager pondManager,
                           AlertMapper alertMapper,
                           OperationLogMapper operationLogMapper) {
        this.accessService = accessService;
        this.pondConfigMapper = pondConfigMapper;
        this.sysUserMapper = sysUserMapper;
        this.applyService = applyService;
        this.platformService = platformService;
        this.alertService = alertService;
        this.pondManager = pondManager;
        this.alertMapper = alertMapper;
        this.operationLogMapper = operationLogMapper;
    }

    /** 全站概览：塘口数、在养数、待审数、用户数、总面积 */
    @GetMapping("/stats")
    public Result<Map<String, Object>> stats() {
        accessService.requireAdmin();
        List<PondConfig> ponds = pondConfigMapper.selectList(null);
        long active = ponds.stream().filter(p -> p.getLifecycle() == null || "active".equals(p.getLifecycle())).count();
        long closed = ponds.stream().filter(p -> "closed".equals(p.getLifecycle())).count();
        double area = ponds.stream()
                .filter(p -> p.getAreaMu() != null)
                .mapToDouble(p -> p.getAreaMu().doubleValue())
                .sum();

        Map<String, Object> stats = new HashMap<>();
        stats.put("pondTotal", ponds.size());
        stats.put("pondActive", active);
        stats.put("pondClosed", closed);
        stats.put("pondArea", Math.round(area * 10) / 10.0);
        stats.put("pending", applyService.pendingCount());
        stats.put("userTotal", sysUserMapper.selectCount(null));
        return Result.success(stats);
    }

    /** 用户列表，附带每人塘口数 */
    @GetMapping("/users")
    public Result<List<Map<String, Object>>> users() {
        accessService.requireAdmin();
        List<SysUser> users = sysUserMapper.selectList(
                new LambdaQueryWrapper<SysUser>().orderByAsc(SysUser::getId));
        List<Map<String, Object>> list = new ArrayList<>();
        for (SysUser user : users) {
            Long pondCount = pondConfigMapper.selectCount(
                    new LambdaQueryWrapper<PondConfig>().eq(PondConfig::getOwnerId, user.getId()));
            Map<String, Object> row = new HashMap<>();
            row.put("id", user.getId());
            row.put("username", user.getUsername());
            row.put("displayName", user.getDisplayName());
            row.put("role", user.getRole());
            row.put("enabled", user.getEnabled());
            row.put("pondCount", pondCount == null ? 0 : pondCount);
            list.add(row);
        }
        return Result.success(list);
    }

    /** 启用 / 停用账号 */
    @PostMapping("/users/{id}/toggle")
    public Result<Void> toggleUser(@PathVariable Long id) {
        accessService.requireAdmin();
        SysUser user = sysUserMapper.selectById(id);
        if (user == null) {
            throw new BusinessException("用户不存在：" + id);
        }
        if ("admin".equalsIgnoreCase(user.getRole())) {
            throw new BusinessException("管理员账号不能被停用");
        }
        if (id.equals(UserContext.userId())) {
            throw new BusinessException("不能停用自己的账号");
        }
        user.setEnabled(user.getEnabled() != null && user.getEnabled() == 1 ? 0 : 1);
        sysUserMapper.updateById(user);
        return Result.success();
    }

    /** 用户详情：他的塘口与申请记录 */
    @GetMapping("/users/{id}")
    public Result<Map<String, Object>> userDetail(@PathVariable Long id) {
        accessService.requireAdmin();
        SysUser user = sysUserMapper.selectById(id);
        if (user == null) {
            throw new BusinessException("用户不存在：" + id);
        }
        List<PondConfig> ponds = pondConfigMapper.selectList(
                new LambdaQueryWrapper<PondConfig>().eq(PondConfig::getOwnerId, id).orderByAsc(PondConfig::getId));
        List<Map<String, Object>> pondRows = new ArrayList<>();
        for (PondConfig pond : ponds) {
            Map<String, Object> row = new HashMap<>();
            row.put("id", pond.getId());
            row.put("pondName", pond.getPondName());
            row.put("areaMu", pond.getAreaMu());
            row.put("species", pond.getSpecies());
            row.put("lifecycle", pond.getLifecycle());
            pondRows.add(row);
        }
        List<com.example.fished.vo.PondApplyVO> applyRows = applyService.listByApplicant(user.getUsername());

        Map<String, Object> detail = new HashMap<>();
        detail.put("id", user.getId());
        detail.put("username", user.getUsername());
        detail.put("displayName", user.getDisplayName());
        detail.put("role", user.getRole());
        detail.put("enabled", user.getEnabled());
        detail.put("ponds", pondRows);
        detail.put("applies", applyRows);
        return Result.success(detail);
    }

    /** 平台设置：读取 */
    @GetMapping("/settings")
    public Result<Map<String, Object>> settings() {
        accessService.requireAdmin();
        Map<String, Object> data = new HashMap<>();
        data.put("registrationEnabled", platformService.getBool("registration.enabled", true));
        data.put("retentionDays", platformService.getConfig("history.retention.days", "31"));
        return Result.success(data);
    }

    /** 平台设置：保存 */
    @PutMapping("/settings")
    public Result<Void> saveSettings(@RequestBody Map<String, Object> body) {
        accessService.requireAdmin();
        if (body != null && body.get("registrationEnabled") != null) {
            platformService.setConfig("registration.enabled", String.valueOf(body.get("registrationEnabled")));
        }
        if (body != null && body.get("retentionDays") != null) {
            platformService.setConfig("history.retention.days", String.valueOf(body.get("retentionDays")));
        }
        return Result.success();
    }

    /** 公告列表 */
    @GetMapping("/notices")
    public Result<List<SysNotice>> notices() {
        accessService.requireAdmin();
        return Result.success(platformService.listNotices(false));
    }

    /** 发布公告 */
    @PostMapping("/notices")
    public Result<SysNotice> publishNotice(@RequestBody Map<String, String> body) {
        accessService.requireAdmin();
        return Result.success(platformService.publish(
                body == null ? null : body.get("title"),
                body == null ? null : body.get("content"),
                body == null ? null : body.get("level"),
                UserContext.username()));
    }

    @PostMapping("/notices/{id}/toggle")
    public Result<Void> toggleNotice(@PathVariable Long id) {
        accessService.requireAdmin();
        platformService.toggleNotice(id);
        return Result.success();
    }

    /** 全站告警：管理员看所有塘口的告警 */
    @GetMapping("/alerts")
    public Result<com.example.fished.common.PageResult<AlertVO>> alerts(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "15") int size,
            @RequestParam(required = false) String level) {
        accessService.requireAdmin();
        Page<Alert> p = alertMapper.selectPage(new Page<>(page, size),
                new LambdaQueryWrapper<Alert>()
                        .eq(level != null && !level.isBlank(), Alert::getLevel, level)
                        .orderByDesc(Alert::getPondTime)
                        .orderByDesc(Alert::getId));
        List<AlertVO> vos = p.getRecords().stream().map(AlertVO::from).toList();
        return Result.success(com.example.fished.common.PageResult.of(p, vos));
    }

    /** 管理员确认告警 */
    @PostMapping("/alerts/{id}/ack")
    public Result<Void> ackAlert(@PathVariable Long id) {
        accessService.requireAdmin();
        alertService.ack(id, UserContext.username());
        return Result.success();
    }

    /** 塘口详情：档案 + 实时运行 + 最近告警，管理员据此判断要不要联系养殖户 */
    @GetMapping("/ponds/{id}")
    public Result<Map<String, Object>> pondDetail(@PathVariable Long id) {
        accessService.requireAdmin();
        PondConfig pond = pondConfigMapper.selectById(id);
        if (pond == null) {
            throw new BusinessException("鱼塘不存在：" + id);
        }
        SysUser owner = pond.getOwnerId() == null ? null : sysUserMapper.selectById(pond.getOwnerId());

        Map<String, Object> detail = new HashMap<>();
        detail.put("id", pond.getId());
        detail.put("pondName", pond.getPondName());
        detail.put("ownerName", owner == null ? null
                : (owner.getDisplayName() == null ? owner.getUsername() : owner.getDisplayName()));
        detail.put("ownerUsername", owner == null ? null : owner.getUsername());
        detail.put("addressRegion", pond.getAddressRegion());
        detail.put("addressDetail", pond.getAddressDetail());
        detail.put("areaMu", pond.getAreaMu());
        detail.put("avgDepth", pond.getAvgDepth());
        detail.put("cultureMode", pond.getCultureMode());
        detail.put("waterSource", pond.getWaterSource());
        detail.put("species", pond.getSpecies());
        detail.put("fryCount", pond.getFryCount());
        detail.put("stockingDate", pond.getStockingDate());
        detail.put("manager", pond.getManager());
        detail.put("lifecycle", pond.getLifecycle());
        detail.put("status", pond.getStatus());

        try {
            var snapshot = pondManager.requireEngine(id).getSnapshot();
            Map<String, Object> runtime = new HashMap<>();
            runtime.put("doValue", snapshot.currentDo());
            runtime.put("ph", snapshot.ph());
            runtime.put("temperature", snapshot.temperature());
            runtime.put("aeratorOn", snapshot.aeratorOn());
            detail.put("runtime", runtime);
        } catch (Exception e) {
            detail.put("runtime", null);
        }

        List<Alert> alerts = alertMapper.selectList(new LambdaQueryWrapper<Alert>()
                .eq(Alert::getPondId, id)
                .orderByDesc(Alert::getPondTime)
                .last("LIMIT 8"));
        detail.put("alerts", alerts.stream().map(AlertVO::from).toList());
        return Result.success(detail);
    }

    /** 全站操作日志 */
    @GetMapping("/logs")
    public Result<com.example.fished.common.PageResult<OperationLogVO>> logs(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "15") int size) {
        accessService.requireAdmin();
        Page<OperationLog> p = operationLogMapper.selectPage(new Page<>(page, size),
                new LambdaQueryWrapper<OperationLog>().orderByDesc(OperationLog::getId));
        List<OperationLogVO> vos = p.getRecords().stream().map(OperationLogVO::from).toList();
        return Result.success(com.example.fished.common.PageResult.of(p, vos));
    }

    /** 管理端塘口总表：含归属用户 */
    @GetMapping("/ponds")
    public Result<List<Map<String, Object>>> ponds() {
        accessService.requireAdmin();
        List<PondConfig> ponds = pondConfigMapper.selectList(
                new LambdaQueryWrapper<PondConfig>().orderByAsc(PondConfig::getId));
        Map<Long, String> owners = new HashMap<>();
        List<Map<String, Object>> list = new ArrayList<>();
        for (PondConfig pond : ponds) {
            String ownerName = null;
            if (pond.getOwnerId() != null) {
                ownerName = owners.computeIfAbsent(pond.getOwnerId(), oid -> {
                    SysUser owner = sysUserMapper.selectById(oid);
                    return owner == null ? null : (owner.getDisplayName() == null
                            ? owner.getUsername() : owner.getDisplayName());
                });
            }
            Map<String, Object> row = new HashMap<>();
            row.put("id", pond.getId());
            row.put("pondName", pond.getPondName());
            row.put("ownerName", ownerName);
            row.put("addressRegion", pond.getAddressRegion());
            row.put("areaMu", pond.getAreaMu());
            row.put("species", pond.getSpecies());
            row.put("cultureMode", pond.getCultureMode());
            row.put("lifecycle", pond.getLifecycle());
            row.put("status", pond.getStatus());
            list.add(row);
        }
        return Result.success(list);
    }
}
