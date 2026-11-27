package com.example.fished.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.example.fished.common.BaseEntity;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;

/**
 * 塘口审批单据，对应表 pond_apply。
 * 建塘与弃置共用一张表，用 apply_type 区分；一条单据只处理一次。
 */
@Data
@EqualsAndHashCode(callSuper = true)
@TableName("pond_apply")
public class PondApply extends BaseEntity {

    private Long pondId;

    /** create / dispose */
    private String applyType;

    /** pending / approved / rejected */
    private String status;

    /** 申请说明（建塘可留空，弃置必填原因） */
    private String reason;

    private String applyBy;

    private LocalDateTime applyTime;

    private String reviewBy;

    private LocalDateTime reviewTime;

    /** 审批意见，驳回时必填 */
    private String reviewNote;
}
