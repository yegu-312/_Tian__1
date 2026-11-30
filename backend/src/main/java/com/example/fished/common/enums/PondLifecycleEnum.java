package com.example.fished.common.enums;

import lombok.Getter;

import java.util.Arrays;
import java.util.Optional;

/**
 * 塘口生命周期。
 * DRAFT：建塘申请待审，尚未启用；ACTIVE：正常在养；
 * DISPOSE_PENDING：弃置申请待审；CLOSED：已弃置，不再运行仿真。
 */
@Getter
public enum PondLifecycleEnum {

    DRAFT("draft", "审核中"),
    ACTIVE("active", "在养"),
    DISPOSE_PENDING("dispose_pending", "弃置审核中"),
    CLOSED("closed", "已弃置");

    private final String code;
    private final String desc;

    PondLifecycleEnum(String code, String desc) {
        this.code = code;
        this.desc = desc;
    }

    public static Optional<PondLifecycleEnum> getByCode(String code) {
        return Arrays.stream(values()).filter(e -> e.getCode().equals(code)).findFirst();
    }

    /** 只有这个状态的塘口才跑仿真、才允许改参数与操作增氧机 */
    public static boolean isRunnable(String code) {
        return ACTIVE.getCode().equals(code);
    }
}
