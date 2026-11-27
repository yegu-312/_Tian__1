package com.example.fished.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** 弃置申请：必须写原因，方便管理端判断 */
@Data
public class PondDisposeDTO {

    @NotBlank(message = "请填写弃置原因")
    @Size(max = 200, message = "原因最多 200 个字符")
    private String reason;
}
