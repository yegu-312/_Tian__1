package com.example.fished.sim.event;

import com.example.fished.common.enums.AlertLevelEnum;
import com.example.fished.common.enums.AlertTypeEnum;
import com.example.fished.sim.AmmoniaGuard;
import com.example.fished.sim.PhGuard;
import com.example.fished.sim.TemperatureGuard;

import java.time.LocalDateTime;

public record AlertRaisedEvent(
        long pondId,
        LocalDateTime pondTime, AlertTypeEnum alertType,
        AlertLevelEnum level,String message,Double doValue
        ) implements SimEvent{
    public static AlertRaisedEvent safetyFloor(long pondId, LocalDateTime pondTime,
                                               double doValue, double safetyFloor){
        return new AlertRaisedEvent(
                pondId,
                pondTime,AlertTypeEnum.DO_SAFETY_FLOOR, AlertLevelEnum.URGENT,
                String.format("溶氧 %.2f 跌破安全下限%.2f", doValue, safetyFloor),doValue);
    }
    public static AlertRaisedEvent onThreshold(long pondId, LocalDateTime pondTime,
                                               double doValue, double onThreshold){
       return new AlertRaisedEvent(
               pondId,
               pondTime,AlertTypeEnum.DO_ON_THRESHOLD,AlertLevelEnum.WARN,
               String.format("溶氧 %.2f 低于开机阈值%.2f", doValue, onThreshold),doValue);
    }

    /** 水温辅助告警：不携带溶氧值，消息中记录水温。 */
    public static AlertRaisedEvent temperatureHigh(long pondId, LocalDateTime pondTime,
                                                   double temperature){
        return new AlertRaisedEvent(
                pondId,
                pondTime,AlertTypeEnum.TEMPERATURE_HIGH,AlertLevelEnum.WARN,
                String.format("水温 %.1f℃ 高于适宜上限 %.1f℃", temperature,
                        TemperatureGuard.COMFORT_MAX), null);
    }

    public static AlertRaisedEvent temperatureLow(long pondId, LocalDateTime pondTime,
                                                  double temperature){
        return new AlertRaisedEvent(
                pondId,
                pondTime,AlertTypeEnum.TEMPERATURE_LOW,AlertLevelEnum.WARN,
                String.format("水温 %.1f℃ 低于适宜下限 %.1f℃", temperature,
                        TemperatureGuard.COMFORT_MIN), null);
    }

    /** pH 偏碱：换水/调水是最直接的处置手段 */
    public static AlertRaisedEvent phHigh(long pondId, LocalDateTime pondTime, double ph){
        return new AlertRaisedEvent(
                pondId, pondTime, AlertTypeEnum.PH_TOO_HIGH, AlertLevelEnum.WARN,
                String.format("pH %.2f 高于适宜上限 %.1f，建议换水稀释", ph, PhGuard.COMFORT_MAX), null);
    }

    public static AlertRaisedEvent phLow(long pondId, LocalDateTime pondTime, double ph){
        return new AlertRaisedEvent(
                pondId, pondTime, AlertTypeEnum.PH_TOO_LOW, AlertLevelEnum.WARN,
                String.format("pH %.2f 低于适宜下限 %.1f，建议换水或调水", ph, PhGuard.COMFORT_MIN), null);
    }

    /** 氨氮偏高：投喂过量或水太老的信号，处置为减料 + 换水 */
    public static AlertRaisedEvent ammoniaHigh(long pondId, LocalDateTime pondTime, double ammonia){
        return new AlertRaisedEvent(
                pondId, pondTime, AlertTypeEnum.AMMONIA_HIGH, AlertLevelEnum.WARN,
                String.format("氨氮 %.3f 高于安全值 %.2f，建议减料并换水", ammonia, AmmoniaGuard.SAFE_MAX), null);
    }
}

