package com.example.fished.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.example.fished.common.BaseEntity;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 鱼塘水体参数配置，对应表 pond_config。
 */
@Data
@EqualsAndHashCode(callSuper = true)
@TableName("pond_config")
public class PondConfig extends  BaseEntity {

    private String pondName;

    private String temperatureMode;

    private BigDecimal baseTemperature;
    private BigDecimal dailyAmplitude;//水温幅度
    private BigDecimal doMin;
    private BigDecimal doMax;
    private BigDecimal produceCoefficient;
    private BigDecimal consumeCoefficient;
    private BigDecimal aeratorRate;//产氧率

    /** 增氧机额定功率（kW），用于电费估算 */
    private BigDecimal aeratorPowerKw;

    /* ---------------- 塘口档案（建档信息，不参与仿真计算） ---------------- */

    /** 地址（省市区） */
    private String addressRegion;
    /** 城市（管理端地区筛选） */
    private String addressCity;
    /** 县区（管理端地区筛选） */
    private String addressCounty;
    /** 详细地址 */
    private String addressDetail;
    /** 水面面积（亩） */
    private BigDecimal areaMu;
    /** 平均水深（米） */
    private BigDecimal avgDepth;
    /** 养殖模式：土塘 / 高位池 / 工厂化 / 网箱 */
    private String cultureMode;
    /** 水源：河水 / 水库 / 井水 / 自来水 / 混合 */
    private String waterSource;
    /** 责任人 */
    private String manager;
    /** 养殖品种 */
    private String species;
    /** 苗种来源 */
    private String frySource;
    /** 放养数量（尾） */
    private Integer fryCount;
    /** 放养日期 */
    private LocalDate stockingDate;
    /** 状态：在养 / 停养 */
    private String status;

    /* ---------------- 归属与审批 ---------------- */

    /** 归属用户，sys_user.id */
    private Long ownerId;

    /** draft / active / dispose_pending / closed */
    private String lifecycle;

}
