package com.example.fished.common.enums;

import lombok.Getter;

import java.util.Arrays;
import java.util.Optional;

@Getter
public enum AlertTypeEnum {
    DO_SAFETY_FLOOR("do_safety_floor","溶氧跌破安全下限"),
    DO_ON_THRESHOLD("do_on_threshold","溶氧低于开机阈值"),
    TEMPERATURE_HIGH("temperature_high","水温高于适宜上限"),
    TEMPERATURE_LOW("temperature_low","水温低于适宜下限"),
    PH_TOO_HIGH("ph_too_high","pH 高于适宜上限"),
    PH_TOO_LOW("ph_too_low","pH 低于适宜下限"),
    AMMONIA_HIGH("ammonia_high","氨氮偏高"),
    CAMERA_PERSON_DETECTED("camera_person_detected", "摄像头检测到人员"),
    INTRUSION("intrusion","人员闯入"),
    DROWNING_RISK("drowning_risk","溺水风险");

    private final String code;
    private final String desc;
    AlertTypeEnum(String code, String desc) {
        this.code = code;
        this.desc = desc;
    }

    public static Optional<AlertTypeEnum> getByCode(String code){
        return Arrays.stream(values()).filter(e->e.getCode().equals(code)).findFirst();
    }
}
