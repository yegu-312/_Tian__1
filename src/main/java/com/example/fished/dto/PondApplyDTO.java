package com.example.fished.dto;

import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** 建塘申请：塘口档案与水体参数一次提交，附带申请说明 */
@Data
@EqualsAndHashCode(callSuper = true)
public class PondApplyDTO extends PondConfigUpdateDTO {

    @Size(max = 200, message = "申请说明最多 200 个字符")
    private String reason;
}
