package com.example.fished.common.enums;

import lombok.Getter;

import java.util.Arrays;
import java.util.Optional;

/** 审批单据类型：建塘申请、弃置申请、删除申请 */
@Getter
public enum ApplyTypeEnum {

    CREATE("create", "建塘申请"),
    DISPOSE("dispose", "弃置申请"),
    DELETE("delete", "删除申请");

    private final String code;
    private final String desc;

    ApplyTypeEnum(String code, String desc) {
        this.code = code;
        this.desc = desc;
    }

    public static Optional<ApplyTypeEnum> getByCode(String code) {
        return Arrays.stream(values()).filter(e -> e.getCode().equals(code)).findFirst();
    }
}
