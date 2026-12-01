package com.example.fished.dto;

import com.example.fished.common.enums.TemperatureModeEnum;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
public class PondConfigUpdateDTO {

    @NotBlank(message = "鱼塘名称不能为空")
    @Size(max = 64, message = "鱼塘名称最多 64 个字符")
    private String pondName;

    /** diurnal = 日内曲线，fixed = 固定值 */
    @NotBlank(message = "温度模式不能为空")
    private String temperatureMode;

    @NotNull(message = "基准温度不能为空")
    @DecimalMin(value = "0.0", message =
            "基准温度不能为负")
    @DecimalMax(value = "45.0", message =
            "基准温度不能超过 45℃")
    private BigDecimal baseTemperature;

    @NotNull(message = "昼夜温差振幅不能为空")
    @DecimalMin(value = "0.0", message ="振幅不能为负")
    @DecimalMax(value = "15.0", message = "振幅最多15℃")
    private BigDecimal dailyAmplitude;

    @NotNull(message = "溶氧下限不能为空")
    @DecimalMin(value = "0.0", message ="溶氧下限不能为负")
    private BigDecimal doMin;

    @NotNull(message = "溶氧上限不能为空")
    @DecimalMin(value = "0.0", message =
            "溶氧上限不能为负")
    private BigDecimal doMax;

    @NotNull(message = "产氧系数不能为空")
    @DecimalMin(value = "0.0", message = "产氧系数不能为负")
    @DecimalMax(value = "5.0", message = "产氧系数最多5.0")
    private BigDecimal produceCoefficient;

    @NotNull(message = "耗氧系数不能为空")
    @DecimalMin(value = "0.0", message = "耗氧系数不能为负")
    @DecimalMax(value = "5.0", message = "耗氧系数最多5.0")
    private BigDecimal consumeCoefficient;

    @NotNull(message = "增氧速率不能为空")
    @DecimalMin(value = "0.0", message = "增氧速率不能为负")
    @DecimalMax(value = "10.0", message = "增氧速率最多 10.0")
    private BigDecimal aeratorRate;

    /** 增氧机额定功率；演示机组默认 1.5 kW */
    @NotNull(message = "增氧机功率不能为空")
    @DecimalMin(value = "0.01", message = "增氧机功率必须大于 0")
    @DecimalMax(value = "100.0", message = "增氧机功率最多 100 kW")
    @Digits(integer = 3, fraction = 2, message = "增氧机功率最多 2 位小数")
    private BigDecimal aeratorPowerKw;

    /* ---------------- 塘口档案（选填，建档信息） ---------------- */

    @Size(max = 64, message = "地址（省市区）最多 64 个字符")
    private String addressRegion;

    @Size(max = 32, message = "城市最多 32 个字符")
    private String addressCity;

    @Size(max = 32, message = "县区最多 32 个字符")
    private String addressCounty;

    @Size(max = 128, message = "详细地址最多 128 个字符")
    private String addressDetail;

    @DecimalMin(value = "0.0", message = "水面面积不能为负")
    @DecimalMax(value = "100000.0", message = "水面面积超出范围")
    private BigDecimal areaMu;

    @DecimalMin(value = "0.0", message = "平均水深不能为负")
    @DecimalMax(value = "100.0", message = "平均水深超出范围")
    private BigDecimal avgDepth;

    @Size(max = 16, message = "养殖模式最多 16 个字符")
    private String cultureMode;

    @Size(max = 16, message = "水源最多 16 个字符")
    private String waterSource;

    @Size(max = 32, message = "责任人最多 32 个字符")
    private String manager;

    @Size(max = 32, message = "养殖品种最多 32 个字符")
    private String species;

    @Size(max = 64, message = "苗种来源最多 64 个字符")
    private String frySource;

    @Min(value = 0, message = "放养数量不能为负")
    private Integer fryCount;

    private LocalDate stockingDate;

    @Size(max = 12, message = "状态最多 12 个字符")
    private String status;

    @AssertTrue(message="溶氧上限必须大于下限")
    public boolean isDoRangeValid() {
        if (doMin == null || doMax == null) {
            return true;
        }
        return doMax.compareTo(doMin)>0;
    }

    @AssertTrue(message = "温度模式只能是diurnal或fixed")
    public boolean isTemperatureModeValid(){
        return temperatureMode !=null&& TemperatureModeEnum.getByCode(temperatureMode).isPresent();
    }
}