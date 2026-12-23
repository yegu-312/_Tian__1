package com.example.fished.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.example.fished.common.BusinessException;
import com.example.fished.common.PageResult;
import com.example.fished.common.enums.AlertStatusEnum;
import com.example.fished.common.enums.OperationActionEnum;
import com.example.fished.common.enums.OperationModuleEnum;
import com.example.fished.dto.AlertQueryDTO;
import com.example.fished.dto.AlertHandlingDTO;
import com.example.fished.entity.Alert;
import com.example.fished.mapper.AlertMapper;
import com.example.fished.service.AlertService;
import com.example.fished.service.OperationLogService;
import com.example.fished.service.PondAccessService;
import com.example.fished.sim.event.AlertRaisedEvent;
import com.example.fished.sim.event.AlertRecoveredEvent;
import com.example.fished.vo.AlertVO;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@Service
public class AlertServiceImpl extends ServiceImpl<AlertMapper, Alert>implements AlertService {
    private final OperationLogService operationLogService;
    private final com.example.fished.mapper.PondConfigMapper pondConfigMapper;
    private final PondAccessService pondAccessService;

    public AlertServiceImpl(OperationLogService operationLogService,
                            com.example.fished.mapper.PondConfigMapper pondConfigMapper,
                            PondAccessService pondAccessService) {
        this.operationLogService = operationLogService;
        this.pondConfigMapper = pondConfigMapper;
        this.pondAccessService = pondAccessService;
    }
    //产生警告
    @Override
    public void raise(AlertRaisedEvent event) {
        Alert entity = new Alert();

        entity.setPondId(event.pondId());
        entity.setAlertType(event.alertType().getCode());
        entity.setLevel(event.level().getCode());

        entity.setStatus(AlertStatusEnum.PENDING.getCode());
        entity.setMessage(truncate(event.message(), 255));
        // 溶氧告警记录溶氧值；水温辅助告警不携带溶氧值，具体水温写在 message 中。
        if (event.doValue() != null) {
            entity.setDoValue(BigDecimal.valueOf(round2(event.doValue())));
        }
        entity.setPondTime(event.pondTime());//鱼塘时间
        entity.setEpisodeId(UUID.randomUUID().toString());
        entity.setTriggerValue(entity.getDoValue());
        save(entity);
    }

    @Override
    public void recover(AlertRecoveredEvent event) {
        Alert alert = getOne(new LambdaQueryWrapper<Alert>()
                .eq(Alert::getPondId, event.pondId())
                .eq(Alert::getAlertType, event.alertType().getCode())
                .in(Alert::getStatus, List.of(AlertStatusEnum.PENDING.getCode(), AlertStatusEnum.ACKNOWLEDGED.getCode()))
                .isNull(Alert::getRecoveredPondTime)
                .orderByDesc(Alert::getCreateTime)
                .orderByDesc(Alert::getId)
                .last("LIMIT 1"));
        if (alert == null) return;
        alert.setStatus(AlertStatusEnum.RECOVERED.getCode());
        alert.setRecoveredPondTime(event.pondTime());
        if (event.value() != null) {
            alert.setRecoveredValue(BigDecimal.valueOf(round2(event.value())));
        }
        if (alert.getPondTime() != null && event.pondTime() != null) {
            alert.setRecoverySeconds(Math.max(0L, java.time.Duration.between(alert.getPondTime(), event.pondTime()).getSeconds()));
        }
        updateById(alert);
    }
    //查询警告记录
    /** 类型筛选支持逗号分隔多值（大类"溶氧"可一次匹配多个细分 code） */
    private List<String> splitTypes(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    @Override
    public PageResult<AlertVO> pageQuery(AlertQueryDTO dto) {
        LambdaQueryWrapper<Alert> wrapper=new LambdaQueryWrapper<Alert>()
                .eq(dto.getPondId() != null, Alert::getPondId, dto.getPondId())
                .eq(dto.getAlertId() != null, Alert::getId, dto.getAlertId())
                // 管理员看全站，养殖户只看自己名下的塘口，避免看到别人的告警
                .in(!com.example.fished.common.UserContext.isAdmin(),
                        Alert::getPondId, myPondIds())
                .eq(StringUtils.hasText(dto.getLevel()),Alert::getLevel,dto.getLevel())
                .eq(StringUtils.hasText(dto.getStatus()),Alert::getStatus,dto.getStatus())
                .isNotNull(Boolean.TRUE.equals(dto.getHandled()), Alert::getHandledAt)
                .isNull(Boolean.FALSE.equals(dto.getHandled()), Alert::getHandledAt)
                .in(StringUtils.hasText(dto.getAlertType()), Alert::getAlertType,
                        splitTypes(dto.getAlertType()))
                .orderByDesc(Alert::getCreateTime)
                .orderByDesc(Alert::getId);

        if (StringUtils.hasText(dto.getKeyword()) || StringUtils.hasText(dto.getCity()) || StringUtils.hasText(dto.getCounty())) {
            LambdaQueryWrapper<com.example.fished.entity.PondConfig> pondQuery = new LambdaQueryWrapper<com.example.fished.entity.PondConfig>()
                    .eq(StringUtils.hasText(dto.getCity()), com.example.fished.entity.PondConfig::getAddressCity, dto.getCity())
                    .eq(StringUtils.hasText(dto.getCounty()), com.example.fished.entity.PondConfig::getAddressCounty, dto.getCounty());
            if (StringUtils.hasText(dto.getKeyword())) {
                pondQuery.and(w -> w
                        .like(com.example.fished.entity.PondConfig::getPondName, dto.getKeyword())
                        .or().like(com.example.fished.entity.PondConfig::getAddressRegion, dto.getKeyword())
                        .or().like(com.example.fished.entity.PondConfig::getAddressDetail, dto.getKeyword()));
            }
            List<Long> pondIds = pondConfigMapper.selectList(pondQuery).stream()
                    .map(com.example.fished.entity.PondConfig::getId).toList();
            if (pondIds.isEmpty() && (StringUtils.hasText(dto.getCity()) || StringUtils.hasText(dto.getCounty()))) {
                wrapper.eq(Alert::getPondId, -1L);
            } else if (pondIds.isEmpty() && StringUtils.hasText(dto.getKeyword())) {
                wrapper.like(Alert::getMessage, dto.getKeyword());
            } else if (!pondIds.isEmpty() && StringUtils.hasText(dto.getKeyword())) {
                wrapper.and(w -> w.like(Alert::getMessage, dto.getKeyword()).or().in(Alert::getPondId, pondIds));
            } else if (!pondIds.isEmpty()) {
                wrapper.in(Alert::getPondId, pondIds);
            }
        }

        Page<Alert> page = page(new Page<>(dto.getPage(), dto.getSize()), wrapper);

        List<AlertVO> vos = page.getRecords().stream().map(AlertVO::from).toList();
        enrichPonds(vos);
        return PageResult.of(page,vos);
    }

    /** 客户端和管理端共用：补鱼塘名和地区，避免详情只能显示 #pondId */
    private void enrichPonds(List<AlertVO> alerts) {
        if (alerts.isEmpty()) return;
        List<Long> pondIds = alerts.stream().map(AlertVO::getPondId).distinct().toList();
        java.util.Map<Long, com.example.fished.entity.PondConfig> ponds = pondConfigMapper
                .selectBatchIds(pondIds)
                .stream()
                .collect(java.util.stream.Collectors.toMap(
                        com.example.fished.entity.PondConfig::getId, pond -> pond));
        for (AlertVO alert : alerts) {
            com.example.fished.entity.PondConfig pond = ponds.get(alert.getPondId());
            if (pond == null) continue;
            alert.setPondName(pond.getPondName());
            alert.setAddressRegion(pond.getAddressRegion());
            alert.setAddressCity(pond.getAddressCity());
            alert.setAddressCounty(pond.getAddressCounty());
        }
    }
    /** 当前用户名下的塘口 ID；没有塘口时返回一个不存在的 ID，避免查全表 */
    private java.util.List<Long> myPondIds() {
        Long userId = com.example.fished.common.UserContext.userId();
        if (userId == null) {
            return java.util.List.of(-1L);
        }
        java.util.List<Long> ids = pondConfigMapper.selectList(
                        new com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<com.example.fished.entity.PondConfig>()
                                .eq(com.example.fished.entity.PondConfig::getOwnerId, userId))
                .stream()
                .map(com.example.fished.entity.PondConfig::getId)
                .toList();
        return ids.isEmpty() ? java.util.List.of(-1L) : ids;
    }

    //确认警告情况
    @Override
    public void ack(Long id, String operator) {
        Alert alert = getById(id);
        if(alert==null){
            throw new BusinessException("告警不存在："+id);
        }
        pondAccessService.requireVisible(alert.getPondId());
        if (AlertStatusEnum.RECOVERED.getCode().equals(alert.getStatus())) {
            throw new BusinessException("告警已经恢复，无需重复确认");
        }
        if(AlertStatusEnum.ACKNOWLEDGED.getCode().equals(alert.getStatus())){
            throw new BusinessException("这条告警已经被"+alert.getAckBy()+"确认过了，无需重复确认");
        }
        alert.setStatus(AlertStatusEnum.ACKNOWLEDGED.getCode());
        alert.setAckTime(LocalDateTime.now());
        alert.setAckBy(operator);
        updateById(alert);

        operationLogService.record(OperationModuleEnum.ALERT, OperationActionEnum.ACK,
                "鱼塘#" + alert.getPondId() + " 确认告警 #" + id + "（" + alert.getAlertType() + "，"
                        + alert.getLevel() + "级，" + alert.getMessage() + "）", operator);
    }

    @Override
    public void handle(Long id, String operator, AlertHandlingDTO dto) {
        Alert alert = getById(id);
        if (alert == null) throw new BusinessException("告警不存在：" + id);
        pondAccessService.requireVisible(alert.getPondId());
        alert.setHandledAt(LocalDateTime.now());
        alert.setHandledBy(operator);
        alert.setHandlingNote(dto.handlingNote().trim());
        updateById(alert);
        operationLogService.record(OperationModuleEnum.ALERT, OperationActionEnum.HANDLE_ALERT,
                "鱼塘#" + alert.getPondId() + " 处置告警 #" + id + "：" + alert.getHandlingNote(), operator);
    }
    //字符串剪切，限制字符串最大长度
    private static String truncate(String s, int max)
    {
        if (s == null) {
            return null;
        }
        return s.length() <= max ? s : s.substring(0, max);
    }
    //保留两位小数
    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
