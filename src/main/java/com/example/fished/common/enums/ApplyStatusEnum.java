package com.example.fished.common.enums;

import lombok.Getter;

import java.util.Arrays;
import java.util.Optional;

/** 审批状态 */
@Getter
public enum ApplyStatusEnum {

    PENDING("pending", "待审核"),
    APPROVED("approved", "已通过"),
    REJECTED("rejected", "已驳回");

    private final String code;
    private final String desc;

    ApplyStatusEnum(String code, String desc) {
        this.code = code;
        this.desc = desc;
    }

    public static Optional<ApplyStatusEnum> getByCode(String code) {
        return Arrays.stream(values()).filter(e -> e.getCode().equals(code)).findFirst();
    }
}
