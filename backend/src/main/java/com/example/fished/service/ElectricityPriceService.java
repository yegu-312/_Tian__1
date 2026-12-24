package com.example.fished.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.example.fished.dto.ElectricityUpdateDTO;
import com.example.fished.entity.ElectricityPrice;
import com.example.fished.sim.ElectricityRate;
import com.example.fished.vo.ElectricityVO;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface ElectricityPriceService extends IService<ElectricityPrice> {
    ElectricityVO getConfig(Long pondId);
    ElectricityVO updateConfig(Long pondId, ElectricityUpdateDTO dto, String operator);
    void recordPowerChange(Long pondId, BigDecimal oldPowerKw, BigDecimal newPowerKw, String operator);
    void recordGearChange(Long pondId, int oldGear, int newGear, String operator);
    void assertChangeAllowed(Long pondId);
    List<ElectricityRate> rates(Long pondId, LocalDateTime from, LocalDateTime to,
                                BigDecimal estimatedPowerKw, int estimatedGear);
}
