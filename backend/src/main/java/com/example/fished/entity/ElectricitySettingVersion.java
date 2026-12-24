package com.example.fished.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("electricity_setting_version")
public class ElectricitySettingVersion {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long pondId;
    private LocalDateTime effectiveAt;
    private BigDecimal powerKw;
    private Integer gear;
    private String periodsJson;
    private boolean estimated;
}
