package com.example.fished.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.EqualsAndHashCode;

/**
 * 删除申请：在"弃置申请"的基础上，额外要求做一次身份核验。
 * 前端流程：填理由 → 输入身份证号（与实名认证比对）→ 校验通过才提交给管理端。
 */
@Data
@EqualsAndHashCode(callSuper = true)
public class PondDeleteDTO extends PondDisposeDTO {

    /** 完整 18 位身份证号，或后 6 位；与账号实名信息比对 */
    @NotBlank(message = "请输入身份证号进行身份核验")
    private String idCard;
}
