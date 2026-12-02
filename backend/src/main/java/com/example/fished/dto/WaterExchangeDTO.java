package com.example.fished.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

/**
 * 换水：按比例把塘水换成水源水，同时稀释溶氧、pH 与氨氮。
 * 比例上限 50%，避免一键把整塘换空。
 */
@Data
public class WaterExchangeDTO {

    @NotNull(message = "请选择换水比例")
    @DecimalMin(value = "5", message = "换水比例不能低于 5%")
    @DecimalMax(value = "50", message = "单次换水比例不能超过 50%")
    private Double percent;
}
