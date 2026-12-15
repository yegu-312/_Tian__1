package com.example.fished.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.fished.common.BusinessException;
import com.example.fished.common.PageResult;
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
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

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

    /** 用户列表，附带每人塘口数与主要区域；支持搜索、角色、状态、城市/县区筛选 */
    @GetMapping("/users")
    public Result<PageResult<Map<String, Object>>> users(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) Integer enabled,
            @RequestParam(required = false) Boolean verified,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String county) {
        accessService.requireAdmin();

        LambdaQueryWrapper<SysUser> wrapper = new LambdaQueryWrapper<SysUser>()
                .eq(StringUtils.hasText(role), SysUser::getRole, role)
                .eq(enabled != null, SysUser::getEnabled, enabled)
                .isNull(Boolean.FALSE.equals(verified), SysUser::getVerifiedAt)
                .isNotNull(Boolean.TRUE.equals(verified), SysUser::getVerifiedAt)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(SysUser::getUsername, keyword)
                        .or()
                        .like(SysUser::getDisplayName, keyword)
                        .or()
                        .like(SysUser::getRealName, keyword)
                        .or()
                        .like(SysUser::getPhone, keyword));
        if (StringUtils.hasText(city) || StringUtils.hasText(county)) {
            List<Long> ownerIds = pondOwnerIds(city, county);
            if (ownerIds.isEmpty()) {
                return Result.success(emptyPage(page, size));
            }
            wrapper.in(SysUser::getId, ownerIds);
        }
        wrapper.orderByAsc(SysUser::getId);

        Page<SysUser> p = sysUserMapper.selectPage(new Page<>(page, size), wrapper);
        List<Long> userIds = p.getRecords().stream().map(SysUser::getId).toList();
        List<PondConfig> ownedPonds = userIds.isEmpty()
                ? List.of()
                : pondConfigMapper.selectList(new LambdaQueryWrapper<PondConfig>()
                        .in(PondConfig::getOwnerId, userIds)
                        .orderByAsc(PondConfig::getAddressCity)
                        .orderByAsc(PondConfig::getAddressCounty));

        Map<Long, List<PondConfig>> byOwner = new HashMap<>();
        for (PondConfig pond : ownedPonds) {
            byOwner.computeIfAbsent(pond.getOwnerId(), ignored -> new ArrayList<>()).add(pond);
        }

        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysUser user : p.getRecords()) {
            List<PondConfig> ponds = byOwner.getOrDefault(user.getId(), List.of());
            Set<String> cityNames = new LinkedHashSet<>();
            Set<String> countyNames = new LinkedHashSet<>();
            for (PondConfig pond : ponds) {
                if (StringUtils.hasText(pond.getAddressCity())) cityNames.add(pond.getAddressCity());
                if (StringUtils.hasText(pond.getAddressCounty())) countyNames.add(pond.getAddressCounty());
            }
            String region;
            if (cityNames.isEmpty()) {
                region = null;
            } else if (cityNames.size() == 1) {
                String cityName = cityNames.iterator().next();
                region = countyNames.size() <= 1
                        ? cityName + (countyNames.isEmpty() ? "" : " · " + countyNames.iterator().next())
                        : cityName + " · " + countyNames.size() + " 个县区";
            } else {
                region = cityNames.size() + " 个城市 · " + countyNames.size() + " 个县区";
            }

            Map<String, Object> row = new HashMap<>();
            row.put("id", user.getId());
            row.put("username", user.getUsername());
            row.put("displayName", user.getDisplayName());
            row.put("role", user.getRole());
            row.put("enabled", user.getEnabled());
            row.put("pondCount", ponds.size());
            row.put("verified", isVerified(user));
            row.put("verifiedAt", user.getVerifiedAt());
            row.put("realName", user.getRealName());
            row.put("phoneMasked", maskPhone(user.getPhone()));
            row.put("demo", user.getIsDemo() != null && user.getIsDemo() == 1);
            row.put("city", cityNames.isEmpty() ? null : cityNames.iterator().next());
            row.put("county", countyNames.isEmpty() ? null : countyNames.iterator().next());
            row.put("region", region);
            rows.add(row);
        }
        return Result.success(PageResult.of(p, rows));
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
        detail.put("verified", isVerified(user));
        detail.put("verifiedAt", user.getVerifiedAt());
        detail.put("realName", user.getRealName());
        detail.put("phoneMasked", maskPhone(user.getPhone()));
        detail.put("demo", user.getIsDemo() != null && user.getIsDemo() == 1);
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

    /** 编辑公告：只改内容，不改变发布状态 */
    @PutMapping("/notices/{id}")
    public Result<SysNotice> updateNotice(@PathVariable Long id, @RequestBody Map<String, String> body) {
        accessService.requireAdmin();
        return Result.success(platformService.updateNotice(
                id,
                body == null ? null : body.get("title"),
                body == null ? null : body.get("content"),
                body == null ? null : body.get("level")));
    }

    @PostMapping("/notices/{id}/toggle")
    public Result<Void> toggleNotice(@PathVariable Long id) {
        accessService.requireAdmin();
        platformService.toggleNotice(id);
        return Result.success();
    }

    @DeleteMapping("/notices/{id}")
    public Result<Void> deleteNotice(@PathVariable Long id) {
        accessService.requireAdmin();
        platformService.deleteNotice(id);
        return Result.success();
    }

    /** 全站告警：管理员看所有塘口的告警；支持搜索、状态、城市/县区筛选 */
    @GetMapping("/alerts")
    public Result<PageResult<AlertVO>> alerts(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "15") int size,
            @RequestParam(required = false) String level,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String county) {
        accessService.requireAdmin();

        LambdaQueryWrapper<Alert> wrapper = new LambdaQueryWrapper<Alert>()
                .eq(StringUtils.hasText(level), Alert::getLevel, level)
                .eq(StringUtils.hasText(status), Alert::getStatus, status);

        if (StringUtils.hasText(city) || StringUtils.hasText(county)) {
            List<Long> locationPondIds = pondIdsByLocation(city, county, null);
            if (locationPondIds.isEmpty()) {
                return Result.success(emptyPage(page, size));
            }
            wrapper.in(Alert::getPondId, locationPondIds);
        }

        if (StringUtils.hasText(keyword)) {
            List<Long> keywordPondIds = pondIdsByLocation(null, null, keyword);
            wrapper.and(w -> {
                w.like(Alert::getMessage, keyword);
                if (!keywordPondIds.isEmpty()) {
                    w.or().in(Alert::getPondId, keywordPondIds);
                }
            });
        }
        wrapper.orderByDesc(Alert::getCreateTime).orderByDesc(Alert::getId);

        Page<Alert> p = alertMapper.selectPage(new Page<>(page, size), wrapper);
        List<AlertVO> vos = p.getRecords().stream().map(AlertVO::from).toList();
        enrichAlertPonds(vos);
        return Result.success(PageResult.of(p, vos));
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
                .orderByDesc(Alert::getCreateTime)
                .orderByDesc(Alert::getId)
                .last("LIMIT 8"));
        detail.put("alerts", alerts.stream().map(AlertVO::from).toList());
        return Result.success(detail);
    }

    /** 全站操作日志：支持关键词、模块、动作、操作人筛选 */
    @GetMapping("/logs")
    public Result<PageResult<OperationLogVO>> logs(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String module,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String operator) {
        accessService.requireAdmin();

        LambdaQueryWrapper<OperationLog> wrapper = new LambdaQueryWrapper<OperationLog>()
                .eq(StringUtils.hasText(module), OperationLog::getModule, module)
                .eq(StringUtils.hasText(action), OperationLog::getAction, action)
                .eq(StringUtils.hasText(operator), OperationLog::getOperator, operator)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(OperationLog::getDetail, keyword)
                        .or()
                        .like(OperationLog::getOperator, keyword)
                        .or()
                        .like(OperationLog::getModule, keyword)
                        .or()
                        .like(OperationLog::getAction, keyword))
                .orderByDesc(OperationLog::getCreateTime)
                .orderByDesc(OperationLog::getId);

        Page<OperationLog> p = operationLogMapper.selectPage(new Page<>(page, size), wrapper);
        List<OperationLogVO> vos = p.getRecords().stream().map(OperationLogVO::from).toList();
        return Result.success(PageResult.of(p, vos));
    }

    /** 管理端塘口总表：支持搜索、城市/县区、生命周期与状态筛选、服务端分页 */
    @GetMapping("/ponds")
    public Result<PageResult<Map<String, Object>>> ponds(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String county,
            @RequestParam(required = false) String lifecycle,
            @RequestParam(required = false) String status) {
        accessService.requireAdmin();

        LambdaQueryWrapper<PondConfig> wrapper = new LambdaQueryWrapper<PondConfig>()
                .eq(StringUtils.hasText(city), PondConfig::getAddressCity, city)
                .eq(StringUtils.hasText(county), PondConfig::getAddressCounty, county)
                .eq(StringUtils.hasText(lifecycle), PondConfig::getLifecycle, lifecycle)
                .eq(StringUtils.hasText(status), PondConfig::getStatus, status)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(PondConfig::getPondName, keyword)
                        .or()
                        .like(PondConfig::getAddressRegion, keyword)
                        .or()
                        .like(PondConfig::getAddressDetail, keyword)
                        .or()
                        .like(PondConfig::getSpecies, keyword))
                .orderByAsc(PondConfig::getAddressCity)
                .orderByAsc(PondConfig::getAddressCounty)
                .orderByAsc(PondConfig::getId);

        Page<PondConfig> p = pondConfigMapper.selectPage(new Page<>(page, size), wrapper);
        Map<Long, String> owners = ownerNames(p.getRecords());
        List<Map<String, Object>> list = new ArrayList<>();
        for (PondConfig pond : p.getRecords()) {
            Map<String, Object> row = new HashMap<>();
            row.put("id", pond.getId());
            row.put("pondName", pond.getPondName());
            row.put("ownerName", pond.getOwnerId() == null ? null : owners.get(pond.getOwnerId()));
            row.put("addressRegion", pond.getAddressRegion());
            row.put("addressCity", pond.getAddressCity());
            row.put("addressCounty", pond.getAddressCounty());
            row.put("addressDetail", pond.getAddressDetail());
            row.put("areaMu", pond.getAreaMu());
            row.put("species", pond.getSpecies());
            row.put("cultureMode", pond.getCultureMode());
            row.put("lifecycle", pond.getLifecycle());
            row.put("status", pond.getStatus());
            list.add(row);
        }
        return Result.success(PageResult.of(p, list));
    }

    private List<Long> pondOwnerIds(String city, String county) {
        LambdaQueryWrapper<PondConfig> wrapper = new LambdaQueryWrapper<PondConfig>()
                .select(PondConfig::getOwnerId)
                .isNotNull(PondConfig::getOwnerId)
                .eq(StringUtils.hasText(city), PondConfig::getAddressCity, city)
                .eq(StringUtils.hasText(county), PondConfig::getAddressCounty, county);
        return pondConfigMapper.selectList(wrapper).stream()
                .map(PondConfig::getOwnerId)
                .distinct()
                .toList();
    }

    private List<Long> pondIdsByLocation(String city, String county, String keyword) {
        LambdaQueryWrapper<PondConfig> wrapper = new LambdaQueryWrapper<PondConfig>()
                .select(PondConfig::getId)
                .eq(StringUtils.hasText(city), PondConfig::getAddressCity, city)
                .eq(StringUtils.hasText(county), PondConfig::getAddressCounty, county)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(PondConfig::getPondName, keyword)
                        .or()
                        .like(PondConfig::getAddressRegion, keyword)
                        .or()
                        .like(PondConfig::getAddressDetail, keyword)
                        .or()
                        .like(PondConfig::getSpecies, keyword));
        return pondConfigMapper.selectList(wrapper).stream()
                .map(PondConfig::getId)
                .toList();
    }

    private Map<Long, String> ownerNames(List<PondConfig> ponds) {
        Set<Long> ownerIds = new LinkedHashSet<>();
        for (PondConfig pond : ponds) {
            if (pond.getOwnerId() != null) ownerIds.add(pond.getOwnerId());
        }
        Map<Long, String> names = new HashMap<>();
        if (ownerIds.isEmpty()) return names;
        for (SysUser owner : sysUserMapper.selectBatchIds(ownerIds)) {
            names.put(owner.getId(), owner.getDisplayName() == null
                    ? owner.getUsername() : owner.getDisplayName());
        }
        return names;
    }

    private void enrichAlertPonds(List<AlertVO> alerts) {
        Set<Long> pondIds = new LinkedHashSet<>();
        for (AlertVO alert : alerts) {
            if (alert.getPondId() != null) pondIds.add(alert.getPondId());
        }
        if (pondIds.isEmpty()) return;
        Map<Long, PondConfig> ponds = new HashMap<>();
        for (PondConfig pond : pondConfigMapper.selectBatchIds(pondIds)) {
            ponds.put(pond.getId(), pond);
        }
        for (AlertVO alert : alerts) {
            PondConfig pond = ponds.get(alert.getPondId());
            if (pond == null) continue;
            alert.setPondName(pond.getPondName());
            alert.setAddressRegion(pond.getAddressRegion());
            alert.setAddressCity(pond.getAddressCity());
            alert.setAddressCounty(pond.getAddressCounty());
        }
    }

    private <T> PageResult<T> emptyPage(int page, int size) {
        return new PageResult<>(0, 0, page, size, List.of());
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return null;
        return phone.substring(0, 3) + "****" + phone.substring(phone.length() - 4);
    }

    private static boolean isVerified(SysUser user) {
        return "admin".equalsIgnoreCase(user.getRole()) || user.getVerifiedAt() != null;
    }
}
