package com.example.fished.vo;

import com.example.fished.entity.PondConfig;
import com.example.fished.sim.PondSnapshot;
import lombok.Data;

import java.time.LocalDateTime;

/** 鱼塘列表项，同时带一份当前运行状态，供顶部切换器和鱼塘管理页使用。 */
@Data
public class PondVO {

    private Long id;
    private String pondName;
    private LocalDateTime pondTime;
    private double currentDo;
    private double temperature;
    private double ph;
    private boolean aeratorOn;
    private boolean paused;
    private int speed;

    /* 塘口档案摘要，用于列表展示 */
    private String addressRegion;
    private String addressDetail;
    private java.math.BigDecimal areaMu;
    private java.math.BigDecimal avgDepth;
    private String cultureMode;
    private String species;
    private Integer fryCount;
    private java.time.LocalDate stockingDate;
    private String status;

    /* 归属与审批状态 */
    private Long ownerId;
    private String lifecycle;
    private String lifecycleDesc;

    public static PondVO from(PondConfig config, PondSnapshot snapshot) {
        PondVO vo = new PondVO();
        vo.setId(config.getId());
        vo.setPondName(config.getPondName());
        vo.setAddressRegion(config.getAddressRegion());
        vo.setAddressDetail(config.getAddressDetail());
        vo.setAreaMu(config.getAreaMu());
        vo.setAvgDepth(config.getAvgDepth());
        vo.setCultureMode(config.getCultureMode());
        vo.setSpecies(config.getSpecies());
        vo.setFryCount(config.getFryCount());
        vo.setStockingDate(config.getStockingDate());
        vo.setStatus(config.getStatus());
        vo.setOwnerId(config.getOwnerId());
        vo.setLifecycle(config.getLifecycle());
        vo.setLifecycleDesc(com.example.fished.common.enums.PondLifecycleEnum
                .getByCode(config.getLifecycle() == null ? "active" : config.getLifecycle())
                .map(com.example.fished.common.enums.PondLifecycleEnum::getDesc)
                .orElse(config.getLifecycle()));
        if (snapshot != null) {
            vo.setPondTime(snapshot.pondTime());
            vo.setCurrentDo(snapshot.currentDo());
            vo.setTemperature(snapshot.temperature());
            vo.setPh(snapshot.ph());
            vo.setAeratorOn(snapshot.aeratorOn());
            vo.setPaused(snapshot.paused());
            vo.setSpeed(snapshot.speed());
        }
        return vo;
    }
}
