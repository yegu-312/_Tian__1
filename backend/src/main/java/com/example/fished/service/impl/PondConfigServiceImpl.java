package com.example.fished.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.example.fished.common.BusinessException;
import com.example.fished.common.DiffBuilder;
import com.example.fished.common.RegionResolver;
import com.example.fished.common.enums.OperationActionEnum;
import com.example.fished.common.enums.OperationModuleEnum;
import com.example.fished.dto.PondConfigUpdateDTO;
import com.example.fished.entity.PondConfig;
import com.example.fished.mapper.PondConfigMapper;
import com.example.fished.service.OperationLogService;
import com.example.fished.service.ElectricityPriceService;
import com.example.fished.service.PondAccessService;
import com.example.fished.service.PondConfigService;
import com.example.fished.service.SimReloadService;
import com.example.fished.vo.PondConfigVO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;


@Service
@Slf4j
//鱼塘配置管理的服务实现类
public class PondConfigServiceImpl extends ServiceImpl<PondConfigMapper, PondConfig> implements PondConfigService {
   private final SimReloadService simReloadService;
   private final OperationLogService operationLogService;
   private final PondAccessService accessService;
   private final ElectricityPriceService electricityPriceService;

   public PondConfigServiceImpl(SimReloadService simReloadService,
                                OperationLogService operationLogService,
                                PondAccessService accessService,
                                ElectricityPriceService electricityPriceService) {
       this.simReloadService = simReloadService;
       this.operationLogService = operationLogService;
       this.accessService = accessService;
       this.electricityPriceService = electricityPriceService;
   }
    @Override
    public PondConfigVO getConfig(Long pondId) {
        // 跨用户访问直接拦掉，管理员不受限
        return PondConfigVO.from(accessService.requireVisible(pondId));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PondConfigVO updateConfig(Long pondId, PondConfigUpdateDTO dto, String operator)
    {
        PondConfig entity = accessService.requireOwner(pondId);
        if (entity.getLifecycle() != null && !"active".equals(entity.getLifecycle())) {
            throw new BusinessException("该塘口当前为「" + lifecycleDesc(entity.getLifecycle()) + "」状态，暂不能修改参数");
        }
        PondConfig before = new PondConfig();
        BeanUtils.copyProperties(entity, before);

        entity.setPondName(dto.getPondName());
        entity.setTemperatureMode(dto.getTemperatureMode());
        entity.setBaseTemperature(dto.getBaseTemperature());
        entity.setDailyAmplitude(dto.getDailyAmplitude());
        entity.setDoMin(dto.getDoMin());
        entity.setDoMax(dto.getDoMax());
        entity.setProduceCoefficient(dto.getProduceCoefficient());
        entity.setConsumeCoefficient(dto.getConsumeCoefficient());
        entity.setAeratorRate(dto.getAeratorRate());
        entity.setAeratorPowerKw(dto.getAeratorPowerKw());

        // 塘口档案：允许为空，前端按需填写
        entity.setAddressRegion(dto.getAddressRegion());
        entity.setAddressCity(RegionResolver.resolveCity(dto.getAddressCity(), dto.getAddressRegion()));
        entity.setAddressCounty(RegionResolver.resolveCounty(dto.getAddressCounty(), dto.getAddressRegion()));
        entity.setAddressDetail(dto.getAddressDetail());
        entity.setAreaMu(dto.getAreaMu());
        entity.setAvgDepth(dto.getAvgDepth());
        entity.setCultureMode(dto.getCultureMode());
        entity.setWaterSource(dto.getWaterSource());
        entity.setManager(dto.getManager());
        entity.setSpecies(dto.getSpecies());
        entity.setFrySource(dto.getFrySource());
        entity.setFryCount(dto.getFryCount());
        entity.setStockingDate(dto.getStockingDate());
        entity.setStatus(dto.getStatus() == null || dto.getStatus().isBlank()
                ? "在养" : dto.getStatus());

        updateById(entity);
        if (!java.util.Objects.equals(before.getAeratorPowerKw(), entity.getAeratorPowerKw())) {
            electricityPriceService.recordPowerChange(pondId, before.getAeratorPowerKw(),
                    entity.getAeratorPowerKw(), operator);
        }
        // //通知对应鱼塘的采集引擎重新加载
        simReloadService.reload(pondId);

        operationLogService.record(OperationModuleEnum.POND_CONFIG, OperationActionEnum.UPDATE,
                "鱼塘#" + pondId + " " + diff(before, entity), operator);

        return PondConfigVO.from(entity);
    }
    /** 生命周期中文名，用于提示 */
    private static String lifecycleDesc(String code) {
        return switch (code) {
            case "draft" -> "审核中";
            case "rejected" -> "已驳回";
            case "dispose_pending" -> "弃置审核中";
            case "closed" -> "已弃置";
            default -> code;
        };
    }

    //记录操作日志（对比差异记日志）
    private static String diff(PondConfig before,
                               PondConfig after) {
        return new DiffBuilder()
                .appendIfChanged("鱼塘名称",
                        before.getPondName(), after.getPondName())
                .appendIfChanged("温度模式",
                        before.getTemperatureMode(),
                        after.getTemperatureMode())
                .appendIfChanged("基准温度",
                        before.getBaseTemperature(),
                        after.getBaseTemperature())
                .appendIfChanged("昼夜振幅",
                        before.getDailyAmplitude(), after.getDailyAmplitude())
                .appendIfChanged("溶氧下限",
                        before.getDoMin(), after.getDoMin())
                .appendIfChanged("溶氧上限",
                        before.getDoMax(), after.getDoMax())
                .appendIfChanged("产氧系数",
                        before.getProduceCoefficient(),
                        after.getProduceCoefficient())
                .appendIfChanged("耗氧系数",
                        before.getConsumeCoefficient(),
                        after.getConsumeCoefficient())
                .appendIfChanged("增氧速率",
                        before.getAeratorRate(), after.getAeratorRate())
                .appendIfChanged("增氧机功率(kW)",
                        before.getAeratorPowerKw(), after.getAeratorPowerKw())
                .text();
   }
   // 强制获取配置
    private PondConfig requireConfig(Long pondId) {
        PondConfig entity = getById(pondId);
        if(entity==null){
            throw new BusinessException( "鱼塘配置不存在：#" + pondId);
        }
        return entity;
    }


}
