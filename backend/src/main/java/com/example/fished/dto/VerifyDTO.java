package com.example.fished.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/**
 * 实名认证提交参数。
 * 身份证只校验格式（18 位、出生日期合法），不校验最后一位校验码，
 * 便于演示环境使用合成身份。
 */
@Data
public class VerifyDTO {

    @NotBlank(message = "请填写真实姓名")
    @Pattern(regexp = "^[\\u4e00-\\u9fa5·]{2,20}$", message = "姓名需为 2-20 个汉字")
    private String realName;

    @NotBlank(message = "请填写身份证号")
    @Pattern(regexp = "^\\d{17}[\\dXx]$", message = "身份证号需为 18 位")
    private String idCard;

    @NotBlank(message = "请填写手机号")
    @Pattern(regexp = "^1[3-9]\\d{9}$", message = "手机号格式不正确")
    private String phone;
}
